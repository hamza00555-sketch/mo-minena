// =============================================================================
// Cloud Function «game» — منطق اللعبة الموثوق (server-authoritative)
// كل عمليات التعديل والحسابات السرية تجري هنا بصلاحيات المشرف (Admin SDK)،
// فلا يحصل أي جهاز (ولا المضيف) على أدوار بقية اللاعبين.
// هوية اللاعب = uid المصادقة المجهولة (غير قابلة للانتحال).
// =============================================================================
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

initializeApp()
const db = getFirestore()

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
    const snap = await roomRef(code).get()
    if (!snap.exists) return code
  }
  throw new HttpsError('internal', 'تعذّر توليد رمز غرفة فريد.')
}

async function getRoom(code) {
  const snap = await roomRef(code).get()
  if (!snap.exists) throw new HttpsError('not-found', 'لا توجد غرفة بهذا الرمز.')
  return snap.data()
}

async function requireHost(code, uid) {
  const p = await playersCol(code).doc(uid).get()
  if (!p.exists || !p.data().is_host) throw new HttpsError('permission-denied', 'هذه العملية للمضيف فقط.')
  return p.data()
}

async function deleteAll(colRef) {
  const snap = await colRef.get()
  const batch = db.batch()
  snap.docs.forEach((d) => batch.delete(d.ref))
  if (snap.size) await batch.commit()
}

async function resetActed(code) {
  const snap = await playersCol(code).get()
  const batch = db.batch()
  snap.docs.forEach((d) => batch.update(d.ref, { acted: false }))
  if (snap.size) await batch.commit()
}

// =============================================================================
// الدالة القابلة للاستدعاء
// =============================================================================
export const game = onCall({ region: 'us-central1' }, async (request) => {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'يلزم تسجيل الدخول.')
  const { action, ...p } = request.data ?? {}

  switch (action) {
    case 'create_room':
      return createRoom(uid, p)
    case 'join_room':
      return joinRoom(uid, p)
    case 'get_me':
      return getMe(uid, p)
    case 'update_settings':
      return updateSettings(uid, p)
    case 'start_game':
      return startGame(uid, p)
    case 'begin_night':
      return beginNight(uid, p)
    case 'night_action':
      return nightAction(uid, p)
    case 'resolve_night':
      return resolveNight(uid, p)
    case 'begin_vote':
      return beginVote(uid, p)
    case 'cast_vote':
      return castVote(uid, p)
    case 'resolve_vote':
      return resolveVote(uid, p)
    case 'next_round':
      return nextRound(uid, p)
    case 'get_summary':
      return getSummary(uid, p)
    default:
      throw new HttpsError('invalid-argument', 'إجراء غير معروف: ' + action)
  }
})

// ---- إنشاء غرفة -----------------------------------------------------------
async function createRoom(uid, { name, settings, theme }) {
  if (!name) throw new HttpsError('invalid-argument', 'الاسم مطلوب.')
  const code = await uniqueCode()
  await roomRef(code).set({
    code,
    status: 'lobby',
    phase: 'lobby',
    round: 0,
    theme: theme ?? 'classic',
    settings: settings ?? {},
    state: {},
    winner: null,
    createdAt: FieldValue.serverTimestamp(),
  })
  await playersCol(code).doc(uid).set({
    name,
    alive: true,
    is_host: true,
    seat: 0,
    acted: false,
    joinedAt: FieldValue.serverTimestamp(),
  })
  await secretsCol(code).doc(uid).set({ role: null, team: null, private_log: [] })
  return { room_id: code, code, player_id: uid }
}

// ---- الانضمام لغرفة -------------------------------------------------------
async function joinRoom(uid, { code, name }) {
  if (!code || !name) throw new HttpsError('invalid-argument', 'البيانات ناقصة.')
  const c = String(code).toUpperCase()
  const room = await getRoom(c)
  const existing = await playersCol(c).doc(uid).get()
  if (existing.exists) return { room_id: c, player_id: uid }
  if (room.status !== 'lobby') throw new HttpsError('failed-precondition', 'بدأت اللعبة بالفعل، لا يمكن الانضمام.')
  const count = (await playersCol(c).get()).size
  await playersCol(c).doc(uid).set({
    name,
    alive: true,
    is_host: false,
    seat: count,
    acted: false,
    joinedAt: FieldValue.serverTimestamp(),
  })
  await secretsCol(c).doc(uid).set({ role: null, team: null, private_log: [] })
  return { room_id: c, player_id: uid }
}

// ---- بيانات اللاعب الخاصة --------------------------------------------------
async function getMe(uid, { room_id }) {
  const [ps, ss] = await Promise.all([playersCol(room_id).doc(uid).get(), secretsCol(room_id).doc(uid).get()])
  if (!ps.exists) throw new HttpsError('not-found', 'لست منضمًّا لهذه الغرفة.')
  const player = ps.data()
  const secret = ss.exists ? ss.data() : { role: null, team: null, private_log: [] }

  let allies = []
  if (secret.team === 'mo_menna') {
    const mates = await secretsCol(room_id).where('team', '==', 'mo_menna').get()
    const ids = mates.docs.map((d) => d.id).filter((id) => id !== uid)
    const names = await Promise.all(ids.map((id) => playersCol(room_id).doc(id).get()))
    allies = names.filter((n) => n.exists).map((n) => ({ id: n.id, name: n.data().name }))
  }

  return {
    player_id: uid,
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
async function updateSettings(uid, { room_id, settings, theme }) {
  await requireHost(room_id, uid)
  const room = await getRoom(room_id)
  if (room.status !== 'lobby') throw new HttpsError('failed-precondition', 'لا يمكن تعديل الإعدادات بعد البدء.')
  const patch = {}
  if (settings) patch.settings = settings
  if (theme) patch.theme = theme
  await roomRef(room_id).update(patch)
  return { ok: true }
}

// ---- بدء اللعبة: توزيع الأدوار سرًّا --------------------------------------
async function startGame(uid, { room_id }) {
  await requireHost(room_id, uid)
  const room = await getRoom(room_id)
  if (room.status !== 'lobby') throw new HttpsError('failed-precondition', 'اللعبة بدأت بالفعل.')
  const playersSnap = await playersCol(room_id).orderBy('seat').get()
  if (playersSnap.size < 4) throw new HttpsError('failed-precondition', 'يلزم 4 لاعبين على الأقل.')

  const s = room.settings ?? {}
  const bag = buildRoleBag(playersSnap.size, s.moMennaCount ?? 1, s.specialRoles ?? [])
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0
  const rnd = mulberry32(seed)
  const roles = shuffle(bag, rnd)
  const ids = shuffle(playersSnap.docs.map((d) => d.id), rnd)

  const batch = db.batch()
  ids.forEach((id, i) => {
    const role = roles[i]
    batch.set(secretsCol(room_id).doc(id), { role, team: ROLES[role].team, private_log: [] })
    batch.update(playersCol(room_id).doc(id), { alive: true, acted: false })
  })
  batch.update(roomRef(room_id), { status: 'playing', phase: 'role_reveal', round: 1, winner: null, state: {} })
  await batch.commit()
  return { ok: true }
}

// ---- بدء الليل ------------------------------------------------------------
async function beginNight(uid, { room_id }) {
  await requireHost(room_id, uid)
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'night' })
  return { ok: true }
}

// ---- إرسال حركة ليلية ------------------------------------------------------
async function nightAction(uid, { room_id, type, target_id }) {
  const [ps, ss, room] = await Promise.all([
    playersCol(room_id).doc(uid).get(),
    secretsCol(room_id).doc(uid).get(),
    getRoom(room_id),
  ])
  if (!ps.exists) throw new HttpsError('not-found', 'لست في هذه الغرفة.')
  if (!ps.data().alive) throw new HttpsError('failed-precondition', 'اللاعبون الخارجون لا يتحركون.')
  if (room.phase !== 'night') throw new HttpsError('failed-precondition', 'ليست مرحلة ليل.')
  const role = ss.data()?.role
  const ability = ROLES[role]?.night
  if (!ability || ability === 'none') throw new HttpsError('permission-denied', 'لا تملك قدرة ليلية.')
  if (type !== ability) throw new HttpsError('invalid-argument', 'نوع الحركة لا يطابق قدرتك.')

  await actionsCol(room_id).doc(uid).set({ type, target_id: target_id ?? null, round: room.round })
  await playersCol(room_id).doc(uid).update({ acted: true })
  return { ok: true }
}

// ---- حلّ الليل (المضيف) ----------------------------------------------------
async function resolveNight(uid, { room_id }) {
  await requireHost(room_id, uid)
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

  // نتائج التحقيق (سجل خاص)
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

  // تحقّق من الفوز (بعد تطبيق الوفيات)
  const roster = [...secrets.entries()].map(([id, s]) => ({
    role: s.role,
    alive: killed.includes(id) ? false : players.get(id)?.alive,
  }))
  const win = checkWin(roster)

  if (win.over) {
    await roomRef(room_id).update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { announcements } })
  } else {
    await roomRef(room_id).update({ phase: 'day', state: { announcements } })
  }
  return { ok: true, killed }
}

// ---- بدء التصويت ----------------------------------------------------------
async function beginVote(uid, { room_id }) {
  await requireHost(room_id, uid)
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'vote' })
  return { ok: true }
}

// ---- الإدلاء بالصوت -------------------------------------------------------
async function castVote(uid, { room_id, target_id }) {
  const [ps, room] = await Promise.all([playersCol(room_id).doc(uid).get(), getRoom(room_id)])
  if (!ps.exists) throw new HttpsError('not-found', 'لست في هذه الغرفة.')
  if (!ps.data().alive) throw new HttpsError('failed-precondition', 'اللاعبون الخارجون لا يصوّتون.')
  if (room.phase !== 'vote') throw new HttpsError('failed-precondition', 'ليست مرحلة تصويت.')
  await votesCol(room_id).doc(uid).set({ target_id: target_id ?? null, round: room.round })
  await playersCol(room_id).doc(uid).update({ acted: true })
  return { ok: true }
}

// ---- حلّ التصويت (المضيف) --------------------------------------------------
async function resolveVote(uid, { room_id }) {
  await requireHost(room_id, uid)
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
    result.eliminated = {
      name: players.get(eliminated)?.name,
      role: revealRole ? secrets.get(eliminated)?.role ?? null : null,
    }
  }
  await deleteAll(votesCol(room_id))

  const roster = [...secrets.entries()].map(([id, s]) => ({
    role: s.role,
    alive: id === eliminated ? false : players.get(id)?.alive,
  }))
  const win = checkWin(roster)

  if (win.over) {
    await roomRef(room_id).update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { vote: result } })
  } else {
    await roomRef(room_id).update({ phase: 'reveal', state: { vote: result } })
  }
  return { ok: true, result }
}

// ---- الجولة التالية (المضيف) ----------------------------------------------
async function nextRound(uid, { room_id }) {
  await requireHost(room_id, uid)
  const room = await getRoom(room_id)
  if (room.status === 'ended') throw new HttpsError('failed-precondition', 'انتهت اللعبة.')
  await resetActed(room_id)
  await roomRef(room_id).update({ phase: 'night', round: (room.round ?? 1) + 1, state: {} })
  return { ok: true }
}

// ---- ملخّص نهاية اللعبة ---------------------------------------------------
async function getSummary(_uid, { room_id }) {
  const room = await getRoom(room_id)
  if (room.status !== 'ended') throw new HttpsError('failed-precondition', 'اللعبة لم تنتهِ بعد.')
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
