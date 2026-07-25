// =============================================================================
// Vercel Serverless Function — خادم لعبة «مو مننا» الموثوق
// كل المنطق السري والحسابات تجري هنا بمفتاح خدمة Firebase (Admin SDK)،
// فلا يحصل أي جهاز (ولا المضيف) على أدوار بقية اللاعبين.
// هوية اللاعب = رمز جهاز سرّي يُرسله العميل ويُخزَّن فقط في مستندات مقفلة.
// =============================================================================
import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

// ---- تهيئة Admin SDK (مرة واحدة) ------------------------------------------
function loadServiceAccount() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) return JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
  // احتياطي: ملف مرفق بجانب الدالة (لا يُرفع إلى git)
  try {
    const url = new URL('./_sa.json', import.meta.url)
    return JSON.parse(readFileSync(url, 'utf8'))
  } catch {
    return null
  }
}

// تهيئة كسولة: تحدث عند أول طلب، فيظهر خطأ واضح بدل انهيار الدالة إن غاب المفتاح.
let db
function ensureInit() {
  if (db) return
  const sa = loadServiceAccount()
  if (!sa) {
    throw new Err('لم يُضبط مفتاح خدمة Firebase على الخادم بعد (FIREBASE_SERVICE_ACCOUNT).')
  }
  if (!getApps().length) initializeApp({ credential: cert(sa) })
  db = getFirestore()
}

// ---- محرّك اللعبة (نسخة موازية لـ src/game/engine.ts) ----------------------
const ROLES = {
  mo_menna: { team: 'mo_menna', night: 'kill', order: 20 },
  misleader: { team: 'mo_menna', night: 'none', order: 25 },
  protector: { team: 'menna', night: 'protect', order: 10 },
  detective: { team: 'menna', night: 'investigate', order: 30 },
  watcher: { team: 'menna', night: 'none', order: 40 },
  neutral: { team: 'neutral', night: 'none', order: 50 },
  citizen: { team: 'menna', night: 'none', order: 99 },
}
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffle(arr, rnd) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
function buildRoleBag(count, moMennaCount, specialRoles) {
  const bag = []
  for (let i = 0; i < moMennaCount; i++) bag.push('mo_menna')
  for (const r of specialRoles) bag.push(r)
  while (bag.length < count) bag.push('citizen')
  return bag.slice(0, count)
}
function pickMostCommon(targets) {
  if (!targets.length) return null
  const counts = new Map()
  let best = null
  let bestC = 0
  for (const t of targets) {
    const c = (counts.get(t) ?? 0) + 1
    counts.set(t, c)
    if (c >= bestC) {
      bestC = c
      best = t
    }
  }
  return best
}
function checkWin(players) {
  const alive = players.filter((p) => p.alive)
  const moAlive = alive.filter((p) => ROLES[p.role]?.team === 'mo_menna').length
  const others = alive.length - moAlive
  if (moAlive === 0) return { over: true, winner: 'menna' }
  if (moAlive >= others) return { over: true, winner: 'mo_menna' }
  return { over: false, winner: null }
}

// ---- أدوات Firestore ------------------------------------------------------
const roomRef = (code) => db.collection('rooms').doc(code)
const playersCol = (code) => roomRef(code).collection('players')
const secretsCol = (code) => roomRef(code).collection('secrets')
const actionsCol = (code) => roomRef(code).collection('night_actions')
const votesCol = (code) => roomRef(code).collection('votes')

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}
async function uniqueCode() {
  for (let i = 0; i < 8; i++) {
    const code = randomCode()
    if (!(await roomRef(code).get()).exists) return code
  }
  throw new Err('تعذّر توليد رمز غرفة فريد.')
}
class Err extends Error {}

async function getRoom(code) {
  const snap = await roomRef(code).get()
  if (!snap.exists) throw new Err('لا توجد غرفة بهذا الرمز.')
  return snap.data()
}
// يعثر على اللاعب عبر رمز جهازه السرّي
async function playerByDevice(code, device) {
  const q = await secretsCol(code).where('device_id', '==', device).limit(1).get()
  if (q.empty) return null
  const secret = q.docs[0]
  const playerId = secret.id
  const p = await playersCol(code).doc(playerId).get()
  if (!p.exists) return null
  return { playerId, secret: secret.data(), player: p.data() }
}
async function requireHost(code, device) {
  const me = await playerByDevice(code, device)
  if (!me || !me.player.is_host) throw new Err('هذه العملية للمضيف فقط.')
  return me
}
async function deleteAll(colRef) {
  const snap = await colRef.get()
  if (!snap.size) return
  const batch = db.batch()
  snap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
}
async function resetActed(code) {
  const snap = await playersCol(code).get()
  if (!snap.size) return
  const batch = db.batch()
  snap.docs.forEach((d) => batch.update(d.ref, { acted: false }))
  await batch.commit()
}
// عدّاد تغيير على مستوى الغرفة: يسمح للعملاء باكتشاف الجديد بقراءة واحدة رخيصة.
async function bump(code) {
  try {
    await roomRef(code).update({ rev: FieldValue.increment(1) })
  } catch {
    /* الغرفة قد تكون حُذفت */
  }
}

// =============================================================================
// المعالج (Vercel handler)
// =============================================================================
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      body = {}
    }
  }
  const { action, device, ...p } = body ?? {}
  if (!device) return res.status(400).json({ error: 'رمز الجهاز مطلوب.' })

  try {
    const out = await route(action, device, p)
    return res.status(200).json(out)
  } catch (e) {
    const raw = String(e?.message ?? '')
    let msg = e instanceof Err ? e.message : raw || 'خطأ غير متوقع'
    if (/RESOURCE_EXHAUSTED|Quota exceeded/i.test(raw)) {
      msg = 'قاعدة البيانات بلغت حصّتها اليومية المجانية مؤقتًا. تتجدّد تلقائيًا خلال ساعات، أو فعّل خطة Blaze في Firebase لإزالة الحدّ.'
    }
    return res.status(e instanceof Err ? 400 : 500).json({ error: msg })
  }
}

// يسمح باستدعاء المنطق من الاختبارات المحلية أيضًا
export async function route(action, device, p) {
  ensureInit()
  switch (action) {
    case 'create_room': return createRoom(device, p)
    case 'join_room': return joinRoom(device, p)
    case 'poll': return pollRoom(device, p)
    case 'get_state': return getState(device, p)
    case 'update_settings': return updateSettings(device, p)
    case 'start_game': return startGame(device, p)
    case 'begin_night': return beginNight(device, p)
    case 'night_action': return nightAction(device, p)
    case 'resolve_night': return resolveNight(device, p)
    case 'begin_vote': return beginVote(device, p)
    case 'cast_vote': return castVote(device, p)
    case 'resolve_vote': return resolveVote(device, p)
    case 'next_round': return nextRound(device, p)
    case 'get_summary': return getSummary(device, p)
    default: throw new Err('إجراء غير معروف: ' + action)
  }
}

// ---- إنشاء غرفة -----------------------------------------------------------
async function createRoom(device, { name, settings, theme }) {
  if (!name) throw new Err('الاسم مطلوب.')
  const code = await uniqueCode()
  const playerId = randomUUID()
  await roomRef(code).set({
    code,
    status: 'lobby',
    phase: 'lobby',
    round: 0,
    rev: 0,
    theme: theme ?? 'classic',
    settings: settings ?? {},
    state: {},
    winner: null,
    createdAt: FieldValue.serverTimestamp(),
  })
  await playersCol(code).doc(playerId).set({ name, alive: true, is_host: true, seat: 0, acted: false })
  await secretsCol(code).doc(playerId).set({ device_id: device, role: null, team: null, private_log: [] })
  return { room_id: code, code, player_id: playerId }
}

// ---- الانضمام لغرفة -------------------------------------------------------
async function joinRoom(device, { code, name }) {
  if (!code || !name) throw new Err('البيانات ناقصة.')
  const c = String(code).toUpperCase()
  const room = await getRoom(c)
  const existing = await playerByDevice(c, device)
  if (existing) return { room_id: c, player_id: existing.playerId }
  if (room.status !== 'lobby') throw new Err('بدأت اللعبة بالفعل، لا يمكن الانضمام.')
  const seat = (await playersCol(c).get()).size
  const playerId = randomUUID()
  await playersCol(c).doc(playerId).set({ name, alive: true, is_host: false, seat, acted: false })
  await secretsCol(c).doc(playerId).set({ device_id: device, role: null, team: null, private_log: [] })
  await bump(c)
  return { room_id: c, player_id: playerId }
}

// ---- استطلاع خفيف: قراءة مستند الغرفة فقط (قراءة واحدة) --------------------
// العميل يستدعيه كثيرًا؛ ولا يجلب الحالة الكاملة إلا عند تغيّر rev.
async function pollRoom(_device, { room_id }) {
  const snap = await roomRef(room_id).get()
  if (!snap.exists) return { exists: false }
  const d = snap.data()
  return { exists: true, phase: d.phase, round: d.round, status: d.status, rev: d.rev ?? 0 }
}

// ---- الحالة المجمّعة (للمزامنة بالاستطلاع) --------------------------------
async function getState(device, { room_id }) {
  const roomSnap = await roomRef(room_id).get()
  if (!roomSnap.exists) return { room: null, players: [], me: null }
  const room = { id: roomSnap.id, ...roomSnap.data() }
  delete room.createdAt

  const playersSnap = await playersCol(room_id).orderBy('seat').get()
  const players = playersSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

  const me = await meInfo(room_id, device)
  return { room, players, me }
}

async function meInfo(code, device) {
  const found = await playerByDevice(code, device)
  if (!found) return null
  const { playerId, secret, player } = found
  let allies = []
  if (secret.team === 'mo_menna') {
    const mates = await secretsCol(code).where('team', '==', 'mo_menna').get()
    const ids = mates.docs.map((d) => d.id).filter((id) => id !== playerId)
    const names = await Promise.all(ids.map((id) => playersCol(code).doc(id).get()))
    allies = names.filter((n) => n.exists).map((n) => ({ id: n.id, name: n.data().name }))
  }
  return {
    player_id: playerId,
    is_host: player.is_host,
    name: player.name,
    alive: player.alive,
    role: secret.role,
    team: secret.team,
    private_log: secret.private_log ?? [],
    allies,
  }
}

// ---- تعديل الإعدادات (المضيف) ---------------------------------------------
async function updateSettings(device, { room_id, settings, theme }) {
  await requireHost(room_id, device)
  const room = await getRoom(room_id)
  if (room.status !== 'lobby') throw new Err('لا يمكن تعديل الإعدادات بعد البدء.')
  const patch = {}
  if (settings) patch.settings = settings
  if (theme) patch.theme = theme
  patch.rev = FieldValue.increment(1)
  await roomRef(room_id).update(patch)
  return { ok: true }
}

// ---- بدء اللعبة: توزيع الأدوار سرًّا --------------------------------------
async function startGame(device, { room_id }) {
  await requireHost(room_id, device)
  const room = await getRoom(room_id)
  if (room.status !== 'lobby') throw new Err('اللعبة بدأت بالفعل.')
  const playersSnap = await playersCol(room_id).orderBy('seat').get()
  if (playersSnap.size < 4) throw new Err('يلزم 4 لاعبين على الأقل.')

  const s = room.settings ?? {}
  const bag = buildRoleBag(playersSnap.size, s.moMennaCount ?? 1, s.specialRoles ?? [])
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0
  const rnd = mulberry32(seed)
  const roles = shuffle(bag, rnd)
  const ids = shuffle(playersSnap.docs.map((d) => d.id), rnd)

  const batch = db.batch()
  ids.forEach((id, i) => {
    const role = roles[i]
    batch.update(secretsCol(room_id).doc(id), { role, team: ROLES[role].team, private_log: [] })
    batch.update(playersCol(room_id).doc(id), { alive: true, acted: false })
  })
  batch.update(roomRef(room_id), {
    status: 'playing',
    phase: 'role_reveal',
    round: 1,
    winner: null,
    state: {},
    rev: FieldValue.increment(1),
  })
  await batch.commit()
  return { ok: true }
}

async function beginNight(device, { room_id }) {
  await requireHost(room_id, device)
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'night', rev: FieldValue.increment(1) })
  return { ok: true }
}

// ---- إرسال حركة ليلية ------------------------------------------------------
async function nightAction(device, { room_id, type, target_id }) {
  const me = await playerByDevice(room_id, device)
  if (!me) throw new Err('لست في هذه الغرفة.')
  if (!me.player.alive) throw new Err('اللاعبون الخارجون لا يتحركون.')
  const room = await getRoom(room_id)
  if (room.phase !== 'night') throw new Err('ليست مرحلة ليل.')
  const ability = ROLES[me.secret.role]?.night
  if (!ability || ability === 'none') throw new Err('لا تملك قدرة ليلية.')
  if (type !== ability) throw new Err('نوع الحركة لا يطابق قدرتك.')
  await actionsCol(room_id).doc(me.playerId).set({ type, target_id: target_id ?? null, round: room.round })
  await playersCol(room_id).doc(me.playerId).update({ acted: true })
  await bump(room_id)
  return { ok: true }
}

// ---- حلّ الليل (المضيف) ----------------------------------------------------
async function resolveNight(device, { room_id }) {
  await requireHost(room_id, device)
  const room = await getRoom(room_id)
  const [secretsSnap, playersSnap, actionsSnap] = await Promise.all([
    secretsCol(room_id).get(),
    playersCol(room_id).get(),
    actionsCol(room_id).where('round', '==', room.round).get(),
  ])
  const players = new Map(playersSnap.docs.map((d) => [d.id, d.data()]))
  const secrets = new Map(secretsSnap.docs.map((d) => [d.id, d.data()]))
  const actions = actionsSnap.docs.map((d) => ({ actor_id: d.id, ...d.data() }))
  const aliveOf = (id) => players.get(id)?.alive

  const kills = actions.filter((a) => a.type === 'kill' && a.target_id && aliveOf(a.target_id))
  const killTarget = pickMostCommon(kills.map((a) => a.target_id))
  const protectedIds = new Set(actions.filter((a) => a.type === 'protect' && a.target_id).map((a) => a.target_id))
  const misleaderActive = [...secrets.entries()].some(([id, s]) => players.get(id)?.alive && s.role === 'misleader')

  const announcements = []
  const killed = []
  if (killTarget && !protectedIds.has(killTarget)) killed.push(killTarget)

  const batch = db.batch()
  for (const a of actions) {
    if (a.type === 'investigate' && a.target_id) {
      const t = secrets.get(a.target_id)
      if (!t) continue
      let isMo = t.team === 'mo_menna'
      if (misleaderActive) isMo = !isMo
      const tName = players.get(a.target_id)?.name ?? '؟'
      const msg = isMo
        ? `نتيجة تحقيقك: ${tName} يبدو من فريق مو مننا!`
        : `نتيجة تحقيقك: ${tName} يبدو بريئًا (من مننا).`
      const log = Array.isArray(secrets.get(a.actor_id)?.private_log) ? secrets.get(a.actor_id).private_log : []
      log.push({ round: room.round, message: msg })
      batch.update(secretsCol(room_id).doc(a.actor_id), { private_log: log })
    }
  }
  if (killed.length === 0) announcements.push('مرّت الليلة بسلام، لم يُستبعد أحد.')
  else {
    const names = killed.map((id) => players.get(id)?.name ?? '؟').join('، ')
    announcements.push(`تم استبعاد: ${names} خلال الليل.`)
    for (const id of killed) batch.update(playersCol(room_id).doc(id), { alive: false })
  }
  await batch.commit()
  await deleteAll(actionsCol(room_id))

  const roster = [...secrets.entries()].map(([id, s]) => ({
    role: s.role,
    alive: killed.includes(id) ? false : players.get(id)?.alive,
  }))
  const win = checkWin(roster)
  const rev = FieldValue.increment(1)
  if (win.over) {
    await roomRef(room_id).update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { announcements }, rev })
  } else {
    await roomRef(room_id).update({ phase: 'day', state: { announcements }, rev })
  }
  return { ok: true, killed }
}

async function beginVote(device, { room_id }) {
  await requireHost(room_id, device)
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'vote', rev: FieldValue.increment(1) })
  return { ok: true }
}

async function castVote(device, { room_id, target_id }) {
  const me = await playerByDevice(room_id, device)
  if (!me) throw new Err('لست في هذه الغرفة.')
  if (!me.player.alive) throw new Err('اللاعبون الخارجون لا يصوّتون.')
  const room = await getRoom(room_id)
  if (room.phase !== 'vote') throw new Err('ليست مرحلة تصويت.')
  await votesCol(room_id).doc(me.playerId).set({ target_id: target_id ?? null, round: room.round })
  await playersCol(room_id).doc(me.playerId).update({ acted: true })
  await bump(room_id)
  return { ok: true }
}

async function resolveVote(device, { room_id }) {
  await requireHost(room_id, device)
  const room = await getRoom(room_id)
  const [secretsSnap, playersSnap, votesSnap] = await Promise.all([
    secretsCol(room_id).get(),
    playersCol(room_id).get(),
    votesCol(room_id).where('round', '==', room.round).get(),
  ])
  const players = new Map(playersSnap.docs.map((d) => [d.id, d.data()]))
  const secrets = new Map(secretsSnap.docs.map((d) => [d.id, d.data()]))
  const aliveSet = new Set([...players.entries()].filter(([, v]) => v.alive).map(([id]) => id))

  const counts = new Map()
  votesSnap.docs.forEach((d) => {
    const t = d.data().target_id
    if (!t || !aliveSet.has(t)) return
    counts.set(t, (counts.get(t) ?? 0) + 1)
  })
  const tally = [...counts.entries()]
    .map(([id, count]) => ({ id, name: players.get(id)?.name, count }))
    .sort((a, b) => b.count - a.count)

  const tieRule = room.settings?.tieRule ?? 'no_elimination'
  let eliminated = null
  let tie = false
  if (tally.length) {
    const top = tally[0].count
    const leaders = tally.filter((t) => t.count === top)
    tie = leaders.length > 1
    if (tie) eliminated = tieRule === 'random' ? leaders[Math.floor(Math.random() * leaders.length)].id : null
    else eliminated = leaders[0].id
  }

  const revealRole = room.settings?.revealRoleOnElimination ?? true
  const result = { tally, tie, eliminated: null }
  if (eliminated) {
    await playersCol(room_id).doc(eliminated).update({ alive: false })
    result.eliminated = { name: players.get(eliminated)?.name, role: revealRole ? secrets.get(eliminated)?.role ?? null : null }
  }
  await deleteAll(votesCol(room_id))

  const roster = [...secrets.entries()].map(([id, s]) => ({
    role: s.role,
    alive: id === eliminated ? false : players.get(id)?.alive,
  }))
  const win = checkWin(roster)
  const rev = FieldValue.increment(1)
  if (win.over) {
    await roomRef(room_id).update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { vote: result }, rev })
  } else {
    await roomRef(room_id).update({ phase: 'reveal', state: { vote: result }, rev })
  }
  return { ok: true, result }
}

async function nextRound(device, { room_id }) {
  await requireHost(room_id, device)
  const room = await getRoom(room_id)
  if (room.status === 'ended') throw new Err('انتهت اللعبة.')
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'night', round: (room.round ?? 1) + 1, state: {}, rev: FieldValue.increment(1) })
  return { ok: true }
}

async function getSummary(_device, { room_id }) {
  const room = await getRoom(room_id)
  if (room.status !== 'ended') throw new Err('اللعبة لم تنتهِ بعد.')
  const [secretsSnap, playersSnap] = await Promise.all([secretsCol(room_id).get(), playersCol(room_id).get()])
  const players = new Map(playersSnap.docs.map((d) => [d.id, d.data()]))
  const roster = secretsSnap.docs
    .map((d) => {
      const pl = players.get(d.id)
      return { name: pl?.name, role: d.data().role, team: d.data().team, alive: pl?.alive, seat: pl?.seat ?? 0 }
    })
    .sort((a, b) => a.seat - b.seat)
  return { winner: room.winner, roster }
}

// redeploy: pick up FIREBASE_SERVICE_ACCOUNT env var

// redeploy: env var added
