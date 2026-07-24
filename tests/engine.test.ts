import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  assignRoles,
  buildRoleBag,
  checkWin,
  mulberry32,
  resolveNight,
  resolveVotes,
  validateSettings,
} from '../src/game/engine.ts'
import type { GameSettings, PlayerLike } from '../src/game/types.ts'

const baseSettings: GameSettings = {
  moMennaCount: 2,
  specialRoles: ['detective', 'protector'],
  discussionSeconds: 120,
  voteSeconds: 30,
  revealRoleOnElimination: true,
  tieRule: 'no_elimination',
  theme: 'classic',
}

test('buildRoleBag fills remaining seats with citizens', () => {
  const bag = buildRoleBag(8, baseSettings)
  assert.equal(bag.length, 8)
  assert.equal(bag.filter((r) => r === 'mo_menna').length, 2)
  assert.equal(bag.filter((r) => r === 'detective').length, 1)
  assert.equal(bag.filter((r) => r === 'protector').length, 1)
  assert.equal(bag.filter((r) => r === 'citizen').length, 4)
})

test('assignRoles is deterministic per seed and covers all players', () => {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']
  const a = assignRoles({ playerIds: ids, settings: baseSettings, seed: 42 })
  const b = assignRoles({ playerIds: ids, settings: baseSettings, seed: 42 })
  assert.deepEqual(a, b)
  assert.equal(Object.keys(a).length, 8)
  const roles = Object.values(a)
  assert.equal(roles.filter((r) => r === 'mo_menna').length, 2)
})

test('validateSettings catches bad configs', () => {
  assert.ok(validateSettings(3, baseSettings)) // too few players
  assert.equal(validateSettings(8, baseSettings), null) // ok
  assert.ok(validateSettings(4, { ...baseSettings, moMennaCount: 2 })) // parity too high
})

test('resolveNight: protector saves the kill target', () => {
  const players: PlayerLike[] = [
    { id: 'm1', name: 'مافيا', role: 'mo_menna', alive: true },
    { id: 'v1', name: 'ضحية', role: 'citizen', alive: true },
    { id: 'pr', name: 'حامي', role: 'protector', alive: true },
  ]
  const res = resolveNight({
    players,
    actions: [
      { actorPlayerId: 'm1', type: 'kill', targetPlayerId: 'v1' },
      { actorPlayerId: 'pr', type: 'protect', targetPlayerId: 'v1' },
    ],
  })
  assert.equal(res.killedPlayerIds.length, 0)
})

test('resolveNight: kill goes through when not protected', () => {
  const players: PlayerLike[] = [
    { id: 'm1', name: 'مافيا', role: 'mo_menna', alive: true },
    { id: 'v1', name: 'ضحية', role: 'citizen', alive: true },
    { id: 'pr', name: 'حامي', role: 'protector', alive: true },
  ]
  const res = resolveNight({
    players,
    actions: [
      { actorPlayerId: 'm1', type: 'kill', targetPlayerId: 'v1' },
      { actorPlayerId: 'pr', type: 'protect', targetPlayerId: 'm1' },
    ],
  })
  assert.deepEqual(res.killedPlayerIds, ['v1'])
})

test('resolveNight: detective learns target team', () => {
  const players: PlayerLike[] = [
    { id: 'd1', name: 'محقق', role: 'detective', alive: true },
    { id: 'm1', name: 'مافيا', role: 'mo_menna', alive: true },
  ]
  const res = resolveNight({
    players,
    actions: [{ actorPlayerId: 'd1', type: 'investigate', targetPlayerId: 'm1' }],
  })
  assert.equal(res.privateResults.length, 1)
  assert.match(res.privateResults[0].message, /مو مننا/)
})

test('resolveNight: misleader flips the investigation result', () => {
  const players: PlayerLike[] = [
    { id: 'd1', name: 'محقق', role: 'detective', alive: true },
    { id: 'm1', name: 'مافيا', role: 'mo_menna', alive: true },
    { id: 'mis', name: 'مضلل', role: 'misleader', alive: true },
  ]
  const res = resolveNight({
    players,
    actions: [{ actorPlayerId: 'd1', type: 'investigate', targetPlayerId: 'm1' }],
  })
  assert.match(res.privateResults[0].message, /بريئًا/)
})

test('resolveVotes: highest votes eliminated', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'citizen', alive: true },
    { id: 'c', name: 'ج', role: 'mo_menna', alive: true },
  ]
  const res = resolveVotes(
    players,
    [
      { voterPlayerId: 'a', targetPlayerId: 'c' },
      { voterPlayerId: 'b', targetPlayerId: 'c' },
      { voterPlayerId: 'c', targetPlayerId: 'a' },
    ],
    'no_elimination',
  )
  assert.equal(res.eliminatedPlayerId, 'c')
})

test('resolveVotes: tie with no_elimination keeps everyone', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'citizen', alive: true },
  ]
  const res = resolveVotes(
    players,
    [
      { voterPlayerId: 'a', targetPlayerId: 'b' },
      { voterPlayerId: 'b', targetPlayerId: 'a' },
    ],
    'no_elimination',
  )
  assert.equal(res.tie, true)
  assert.equal(res.eliminatedPlayerId, null)
})

test('resolveVotes: tie with random picks a leader deterministically', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'citizen', alive: true },
  ]
  const rnd = mulberry32(1)
  const res = resolveVotes(
    players,
    [
      { voterPlayerId: 'a', targetPlayerId: 'b' },
      { voterPlayerId: 'b', targetPlayerId: 'a' },
    ],
    'random',
    rnd,
  )
  assert.ok(res.eliminatedPlayerId === 'a' || res.eliminatedPlayerId === 'b')
})

test('checkWin: menna win when no mo_menna left', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'mo_menna', alive: false },
  ]
  assert.deepEqual(checkWin(players), { over: true, winner: 'menna' })
})

test('checkWin: mo_menna win at parity', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'mo_menna', alive: true },
  ]
  assert.deepEqual(checkWin(players), { over: true, winner: 'mo_menna' })
})

test('checkWin: game continues when menna outnumber mo_menna', () => {
  const players: PlayerLike[] = [
    { id: 'a', name: 'أ', role: 'citizen', alive: true },
    { id: 'b', name: 'ب', role: 'citizen', alive: true },
    { id: 'c', name: 'ج', role: 'mo_menna', alive: true },
  ]
  assert.deepEqual(checkWin(players), { over: false, winner: null })
})
