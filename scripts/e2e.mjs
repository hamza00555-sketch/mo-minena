// اختبار شامل لخادم اللعبة (api/game.js) مقابل محاكي Firestore.
// يستدعي دالة route مباشرةً بهويات أجهزة مختلفة ويشغّل جلسة كاملة.
// End-to-end test of the serverless game logic against the Firestore emulator.
import { route } from '../api/game.js'

let pass = 0
let fail = 0
const check = (cond, msg) => {
  if (cond) { pass++; console.log('  ✓', msg) }
  else { fail++; console.error('  ✗', msg) }
}
// كل "جهاز" مجرّد سلسلة رمز مختلفة
const call = (device, action, payload = {}) => route(action, device, payload)

async function run() {
  console.log('E2E: خادم api/game مقابل محاكي Firestore\n')
  const devices = ['host', 'p2', 'p3', 'p4', 'p5', 'p6']

  const settings = {
    moMennaCount: 1,
    specialRoles: ['detective', 'protector'],
    discussionSeconds: 60,
    voteSeconds: 30,
    revealRoleOnElimination: true,
    tieRule: 'no_elimination',
    theme: 'classic',
  }

  const created = await call('host', 'create_room', { name: 'المضيف', settings, theme: 'classic' })
  const code = created.code
  check(!!code && code.length === 5, `أُنشئت الغرفة برمز ${code}`)

  for (const d of devices.slice(1)) {
    const r = await call(d, 'join_room', { code, name: d })
    check(r.room_id === code, `${d} انضمّ`)
  }

  const st0 = await call('host', 'get_state', { room_id: code })
  check(st0.players.length === 6, `عدد اللاعبين = ${st0.players.length}`)
  check(st0.me.is_host === true, 'المضيف معرّف بشكل صحيح')
  check(st0.me.role === null, 'قبل البدء لا دور')

  await call('host', 'start_game', { room_id: code })
  const st1 = await call('host', 'get_state', { room_id: code })
  check(st1.room.phase === 'role_reveal' && st1.room.round === 1, 'انتقلت لمرحلة توزيع الأدوار')

  const me = {}
  for (const d of devices) me[d] = (await call(d, 'get_state', { room_id: code })).me
  const roleCount = {}
  for (const d of devices) roleCount[me[d].role] = (roleCount[me[d].role] ?? 0) + 1
  check(roleCount.mo_menna === 1, 'دور واحد «مو مننا»')
  check(roleCount.detective === 1, 'محقق واحد')
  check(roleCount.protector === 1, 'حامي واحد')
  check((roleCount.citizen ?? 0) === 3, 'ثلاثة «مننا» عاديّون')

  const mafia = devices.find((d) => me[d].role === 'mo_menna')
  const detective = devices.find((d) => me[d].role === 'detective')
  const protector = devices.find((d) => me[d].role === 'protector')
  const citizens = devices.filter((d) => me[d].role === 'citizen')

  // كل لاعب يرى دوره فقط: تحقّق أن قائمة اللاعبين العامة لا تحوي أدوارًا
  check(st1.players.every((p) => !('role' in p) && !('device_id' in p)), 'قائمة اللاعبين العامة بلا أدوار ولا رموز سرية')

  await call('host', 'begin_night', { room_id: code })
  const victim = citizens[0]
  const saved = citizens[1]
  await call(mafia, 'night_action', { room_id: code, type: 'kill', target_id: me[victim].player_id })
  await call(detective, 'night_action', { room_id: code, type: 'investigate', target_id: me[mafia].player_id })
  await call(protector, 'night_action', { room_id: code, type: 'protect', target_id: me[saved].player_id })

  let blocked = false
  try {
    await call(citizens[2], 'night_action', { room_id: code, type: 'kill', target_id: me[mafia].player_id })
  } catch { blocked = true }
  check(blocked, 'المواطن العادي لا يستطيع تنفيذ حركة ليلية')

  await call('host', 'resolve_night', { room_id: code })
  const st2 = await call('host', 'get_state', { room_id: code })
  check(st2.room.phase === 'day', 'انتقلت للنهار')
  const victimRow = st2.players.find((p) => p.id === me[victim].player_id)
  check(victimRow && victimRow.alive === false, 'الضحية غير المحميّة خرجت')

  const detState = await call(detective, 'get_state', { room_id: code })
  check(detState.me.private_log.some((l) => /مو مننا/.test(l.message)), 'المحقق كشف أن الهدف من «مو مننا»')

  await call('host', 'begin_vote', { room_id: code })
  for (const d of devices.filter((x) => x !== victim)) {
    await call(d, 'cast_vote', { room_id: code, target_id: me[mafia].player_id })
  }
  const res = await call('host', 'resolve_vote', { room_id: code })
  check(res.result.eliminated && res.result.eliminated.role === 'mo_menna', 'خرج «مو مننا» بالتصويت وكُشف دوره')

  const st3 = await call('host', 'get_state', { room_id: code })
  check(st3.room.phase === 'gameover' && st3.room.winner === 'menna', 'انتهت اللعبة بفوز «مننا»')

  const summary = await call('host', 'get_summary', { room_id: code })
  check(summary.roster.length === 6 && summary.winner === 'menna', 'ملخّص النهاية يكشف 6 أدوار')

  console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`)
  process.exit(fail === 0 ? 0 : 1)
}

run().catch((e) => {
  console.error('خطأ غير متوقع:', e)
  process.exit(1)
})
