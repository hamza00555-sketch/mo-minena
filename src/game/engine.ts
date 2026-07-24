import { ROLES, roleTeam } from './roles'
import type {
  GameSettings,
  NightAction,
  NightResult,
  PlayerLike,
  RoleId,
  Team,
  Vote,
  VoteResult,
  WinResult,
} from './types'

// محرّك اللعبة: دوال نقية قابلة للاختبار بلا أي اعتماد على الشبكة أو الواجهة.
// Pure, testable game engine — no network/UI dependencies.

/** مولّد أرقام شبه عشوائي بمُدخل ثابت (لاختبار قابل للتكرار) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * يبني قائمة الأدوار الكاملة بناءً على عدد اللاعبين والإعدادات.
 * الباقي بعد مو مننا والأدوار الخاصة يملؤه «مننا العادي».
 */
export function buildRoleBag(playerCount: number, settings: GameSettings): RoleId[] {
  const bag: RoleId[] = []
  for (let i = 0; i < settings.moMennaCount; i++) bag.push('mo_menna')
  for (const r of settings.specialRoles) bag.push(r)
  while (bag.length < playerCount) bag.push('citizen')
  // لو زادت الأدوار عن عدد اللاعبين، نقصّها (مع الحفاظ على مو مننا أولًا)
  return bag.slice(0, playerCount)
}

export interface AssignmentInput {
  playerIds: string[]
  settings: GameSettings
  seed: number
}

/** يوزّع الأدوار عشوائيًا وسرًا على اللاعبين */
export function assignRoles(input: AssignmentInput): Record<string, RoleId> {
  const rnd = mulberry32(input.seed)
  const bag = buildRoleBag(input.playerIds.length, input.settings)
  const shuffledRoles = shuffle(bag, rnd)
  const shuffledPlayers = shuffle(input.playerIds, rnd)
  const out: Record<string, RoleId> = {}
  shuffledPlayers.forEach((pid, i) => {
    out[pid] = shuffledRoles[i]
  })
  return out
}

export function validateSettings(playerCount: number, settings: GameSettings): string | null {
  if (playerCount < 4) return 'يلزم 4 لاعبين على الأقل لبدء اللعبة.'
  if (settings.moMennaCount < 1) return 'يجب أن يكون هناك عضو واحد على الأقل في فريق مو مننا.'
  const specials = settings.specialRoles.length
  if (settings.moMennaCount + specials > playerCount) {
    return 'عدد الأدوار المختارة أكبر من عدد اللاعبين.'
  }
  if (settings.moMennaCount * 2 >= playerCount) {
    return 'عدد فريق مو مننا كبير جدًا مقارنة بعدد اللاعبين.'
  }
  return null
}

// ---------------------------------------------------------------------------
// حلّ مرحلة الليل
// ---------------------------------------------------------------------------

interface ResolveNightInput {
  players: PlayerLike[]
  actions: NightAction[]
  theme?: { killedPublic?: (n: number) => string; safeNight?: string }
}

/**
 * يحسب نتائج الليل: من يموت، النتائج الخاصة (تحقيق)، والإعلانات العامة.
 * القواعد:
 *  - مو مننا يختارون هدفًا واحدًا (يُؤخذ الأكثر تكرارًا، وعند التعادل آخر اختيار).
 *  - الحامي يمنع القتل إذا حمى نفس الهدف.
 *  - المضلل (إن وُجد وتحرّك) يقلب نتيجة تحقيق المحقق.
 */
export function resolveNight(input: ResolveNightInput): NightResult {
  const { players, actions } = input
  const byId = new Map(players.map((p) => [p.id, p]))
  const alive = (id: string | null) => (id ? byId.get(id)?.alive : false)

  // 1) هدف القتل من مو مننا (تصويت جماعي)
  const killVotes = actions.filter((a) => a.type === 'kill' && a.targetPlayerId && alive(a.targetPlayerId))
  const killTarget = pickMostCommonTarget(killVotes.map((a) => a.targetPlayerId!))

  // 2) أهداف الحماية
  const protectedIds = new Set(
    actions.filter((a) => a.type === 'protect' && a.targetPlayerId).map((a) => a.targetPlayerId!),
  )

  // 3) هل تحرّك المضلل؟ (وجود لاعب مضلل حي)
  const misleaderActive = players.some((p) => p.alive && p.role === 'misleader')

  const killedPlayerIds: string[] = []
  const publicAnnouncements: string[] = []
  const privateResults: { playerId: string; message: string }[] = []

  if (killTarget && !protectedIds.has(killTarget)) {
    killedPlayerIds.push(killTarget)
  }

  // 4) نتائج التحقيق
  for (const a of actions) {
    if (a.type === 'investigate' && a.targetPlayerId) {
      const target = byId.get(a.targetPlayerId)
      if (!target) continue
      let isMo = roleTeam(target.role) === 'mo_menna'
      if (misleaderActive) isMo = !isMo // المضلل يقلب النتيجة
      privateResults.push({
        playerId: a.actorPlayerId,
        message: isMo
          ? `نتيجة التحقيق: ${target.name} يبدو من فريق مو مننا!`
          : `نتيجة التحقيق: ${target.name} يبدو بريئًا (من فريق مننا).`,
      })
    }
  }

  if (killedPlayerIds.length === 0) {
    publicAnnouncements.push(input.theme?.safeNight ?? 'مرّت الليلة بسلام، لم يُستبعد أحد.')
  } else {
    const names = killedPlayerIds.map((id) => byId.get(id)?.name ?? '؟').join('، ')
    publicAnnouncements.push(`تم استبعاد: ${names} خلال الليل.`)
  }

  return { killedPlayerIds, privateResults, publicAnnouncements }
}

function pickMostCommonTarget(targets: string[]): string | null {
  if (targets.length === 0) return null
  const counts = new Map<string, number>()
  let best: string | null = null
  let bestCount = 0
  for (const t of targets) {
    const c = (counts.get(t) ?? 0) + 1
    counts.set(t, c)
    // «>=» يجعل آخر اختيار يفوز عند التعادل
    if (c >= bestCount) {
      bestCount = c
      best = t
    }
  }
  return best
}

// ---------------------------------------------------------------------------
// حلّ مرحلة التصويت
// ---------------------------------------------------------------------------

export function resolveVotes(
  players: PlayerLike[],
  votes: Vote[],
  tieRule: GameSettings['tieRule'],
  rnd: () => number = Math.random,
): VoteResult {
  const alivePlayers = new Set(players.filter((p) => p.alive).map((p) => p.id))
  const counts = new Map<string, number>()
  for (const v of votes) {
    if (!v.targetPlayerId) continue
    if (!alivePlayers.has(v.targetPlayerId)) continue
    counts.set(v.targetPlayerId, (counts.get(v.targetPlayerId) ?? 0) + 1)
  }

  const tally = Array.from(counts.entries())
    .map(([targetPlayerId, count]) => ({ targetPlayerId, count }))
    .sort((a, b) => b.count - a.count)

  if (tally.length === 0) {
    return { eliminatedPlayerId: null, tally, tie: false }
  }

  const top = tally[0].count
  const leaders = tally.filter((t) => t.count === top)
  const tie = leaders.length > 1

  let eliminatedPlayerId: string | null
  if (tie) {
    eliminatedPlayerId =
      tieRule === 'random' ? leaders[Math.floor(rnd() * leaders.length)].targetPlayerId : null
  } else {
    eliminatedPlayerId = leaders[0].targetPlayerId
  }

  return { eliminatedPlayerId, tally, tie }
}

// ---------------------------------------------------------------------------
// شرط الفوز
// ---------------------------------------------------------------------------

export function checkWin(players: PlayerLike[]): WinResult {
  const alive = players.filter((p) => p.alive)
  const moAlive = alive.filter((p) => roleTeam(p.role) === 'mo_menna').length
  const othersAlive = alive.length - moAlive

  if (moAlive === 0) return { over: true, winner: 'menna' }
  // مو مننا يفوزون عند بلوغ التعادل مع بقية اللاعبين
  if (moAlive >= othersAlive) return { over: true, winner: 'mo_menna' }
  return { over: false, winner: null }
}

/** ملخص عدّاد الفرق (للعرض) */
export function teamCounts(players: PlayerLike[]): Record<Team, number> {
  const out: Record<Team, number> = { menna: 0, mo_menna: 0, neutral: 0 }
  for (const p of players.filter((p) => p.alive)) out[roleTeam(p.role)]++
  return out
}

/** هل يوجد أي دور بقدرة ليلية حي؟ (لتحديد ما إذا كان يجب تشغيل الليل) */
export function hasNightRoles(players: PlayerLike[]): boolean {
  return players.some((p) => p.alive && ROLES[p.role].night !== 'none')
}
