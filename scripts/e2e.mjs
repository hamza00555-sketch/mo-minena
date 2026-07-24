// اختبار شامل من البداية للنهاية عبر محاكيات Firebase (Auth + Firestore + Functions).
// يشغّل جلسة كاملة: إنشاء غرفة، انضمام، توزيع أدوار، ليل، تصويت، حتى الفوز.
// End-to-end test driving a full game through the real Cloud Function + Firestore.
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInAnonymously } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, collection, getDocs } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const PROJECT = 'mo-minna'
let pass = 0
let fail = 0
function check(cond, msg) {
  if (cond) {
    pass++
    console.log('  ✓', msg)
  } else {
    fail++
    console.error('  ✗', msg)
  }
}

// ينشئ "جهاز لاعب" مستقلًّا: تطبيق Firebase مسمّى بمصادقة مجهولة خاصة به.
async function makeClient(name) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake-api-key', authDomain: 'localhost' }, name)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  const functions = getFunctions(app)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  const cred = await signInAnonymously(auth)
  const fn = httpsCallable(functions, 'game')
  const call = async (action, payload = {}) => (await fn({ action, ...payload })).data
  return { name, uid: cred.user.uid, db, call }
}

async function run() {
  console.log('E2E: تشغيل جلسة كاملة عبر المحاكيات\n')

  const players = ['host', 'p2', 'p3', 'p4', 'p5', 'p6']
  const clients = {}
  for (const n of players) clients[n] = await makeClient(n)
  const host = clients.host

  // 1) إنشاء غرفة
  const settings = {
    moMennaCount: 1,
    specialRoles: ['detective', 'protector'],
    discussionSeconds: 60,
    voteSeconds: 30,
    revealRoleOnElimination: true,
    tieRule: 'no_elimination',
    theme: 'classic',
  }
  const created = await host.call('create_room', { name: 'المضيف', settings, theme: 'classic' })
  const code = created.code
  check(!!code && code.length === 5, `أُنشئت الغرفة برمز ${code}`)

  // 2) انضمام البقية
  for (const n of players.slice(1)) {
    const r = await clients[n].call('join_room', { code, name: n })
    check(r.room_id === code, `${n} انضمّ`)
  }
  const playersSnap = await getDocs(collection(host.db, 'rooms', code, 'players'))
  check(playersSnap.size === 6, `عدد اللاعبين في القاعدة = ${playersSnap.size}`)

  // 3) سرّية الأدوار: لا مستند secrets مقروء من العميل
  let secretsReadable = true
  try {
    await getDocs(collection(host.db, 'rooms', code, 'secrets'))
  } catch {
    secretsReadable = false
  }
  check(!secretsReadable, 'مستندات الأسرار محجوبة عن العملاء (قواعد الأمان تعمل)')

  // 4) بدء اللعبة
  await host.call('start_game', { room_id: code })
  const roomAfterStart = (await getDoc(doc(host.db, 'rooms', code))).data()
  check(roomAfterStart.phase === 'role_reveal' && roomAfterStart.round === 1, 'انتقلت الغرفة لمرحلة توزيع الأدوار')

  // 5) كل لاعب يقرأ دوره الخاص فقط
  const me = {}
  for (const n of players) me[n] = await clients[n].call('get_me', { room_id: code })
  const roleCount = {}
  for (const n of players) roleCount[me[n].role] = (roleCount[me[n].role] ?? 0) + 1
  check(roleCount.mo_menna === 1, 'دور واحد «مو مننا»')
  check(roleCount.detective === 1, 'محقق واحد')
  check(roleCount.protector === 1, 'حامي واحد')
  check((roleCount.citizen ?? 0) === 3, 'ثلاثة «مننا» عاديّون')

  const mafia = players.find((n) => me[n].role === 'mo_menna')
  const detective = players.find((n) => me[n].role === 'detective')
  const protector = players.find((n) => me[n].role === 'protector')
  const citizens = players.filter((n) => me[n].role === 'citizen')
  check(me[mafia].allies.length === 0, 'المافيا الوحيد لا يرى رفاقًا (لا يوجد غيره)')

  // 6) الليل: المافيا يقتل مواطنًا، المحقق يحقق في المافيا، الحامي يحمي مواطنًا آخر
  await host.call('begin_night', { room_id: code })
  const victim = citizens[0]
  const saved = citizens[1]
  await clients[mafia].call('night_action', { room_id: code, type: 'kill', target_id: me[victim].player_id })
  await clients[detective].call('night_action', { room_id: code, type: 'investigate', target_id: me[mafia].player_id })
  await clients[protector].call('night_action', { room_id: code, type: 'protect', target_id: me[saved].player_id })

  // منع غير المصرّح: مواطن يحاول القتل
  let blocked = false
  try {
    await clients[citizens[2]].call('night_action', { room_id: code, type: 'kill', target_id: me[mafia].player_id })
  } catch {
    blocked = true
  }
  check(blocked, 'المواطن العادي لا يستطيع تنفيذ حركة ليلية')

  await host.call('resolve_night', { room_id: code })
  const roomDay = (await getDoc(doc(host.db, 'rooms', code))).data()
  check(roomDay.phase === 'day', 'انتقلت الغرفة للنهار')
  const victimAlive = (await getDoc(doc(host.db, 'rooms', code, 'players', me[victim].player_id))).data().alive
  check(victimAlive === false, 'الضحية غير المحميّة خرجت من اللعبة')

  // 7) نتيجة تحقيق المحقق ظهرت في سجله الخاص
  const detMe = await clients[detective].call('get_me', { room_id: code })
  check(detMe.private_log.some((l) => /مو مننا/.test(l.message)), 'المحقق كشف أن الهدف من «مو مننا»')

  // 8) التصويت: الجميع (الأحياء) يصوّتون على المافيا
  await host.call('begin_vote', { room_id: code })
  const aliveNow = players.filter((n) => n !== victim)
  for (const n of aliveNow) {
    await clients[n].call('cast_vote', { room_id: code, target_id: me[mafia].player_id })
  }
  const res = await host.call('resolve_vote', { room_id: code })
  check(res.result.eliminated && res.result.eliminated.role === 'mo_menna', 'خرج «مو مننا» بالتصويت وكُشف دوره')

  // 9) انتهاء اللعبة بفوز «مننا»
  const roomEnd = (await getDoc(doc(host.db, 'rooms', code))).data()
  check(roomEnd.phase === 'gameover' && roomEnd.winner === 'menna', 'انتهت اللعبة بفوز فريق «مننا»')

  const summary = await host.call('get_summary', { room_id: code })
  check(summary.roster.length === 6 && summary.winner === 'menna', 'ملخّص النهاية يكشف كل الأدوار (6 لاعبين)')

  console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`)
  process.exit(fail === 0 ? 0 : 1)
}

run().catch((e) => {
  console.error('خطأ غير متوقع:', e)
  process.exit(1)
})
