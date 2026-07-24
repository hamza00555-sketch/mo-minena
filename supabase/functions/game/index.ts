// =============================================================================
// Edge Function «game» — منطق اللعبة الموثوق (server-authoritative)
// كل عمليات التعديل والحسابات السرية تجري هنا بمفتاح service_role،
// فلا يحصل أي جهاز (ولا المضيف) على أدوار بقية اللاعبين.
// =============================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2'

// ---- CORS -----------------------------------------------------------------
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const err = (msg: string, status = 400) => json({ error: msg }, status)

// ---- محرّك اللعبة (نسخة موازية لـ src/game/engine.ts) ----------------------
type Team = 'menna' | 'mo_menna' | 'neutral'
type RoleId = 'citizen' | 'mo_menna' | 'detective' | 'protector' | 'watcher' | 'misleader' | 'neutral'
const ROLES: Record<RoleId, { team: Team; night: 'kill' | 'protect' | 'investigate' | 'none'; order: number }> = {
  mo_menna: { team: 'mo_menna', night: 'kill', order: 20 },
  misleader: { team: 'mo_menna', night: 'none', order: 25 },
  protector: { team: 'menna', night: 'protect', order: 10 },
  detective: { team: 'menna', night: 'investigate', order: 30 },
  watcher: { team: 'menna', night: 'none', order: 40 },
  neutral: { team: 'neutral', night: 'none', order: 50 },
  citizen: { team: 'menna', night: 'none', order: 99 },
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
function buildRoleBag(count: number, moMennaCount: number, specialRoles: RoleId[]): RoleId[] {
  const bag: RoleId[] = []
  for (let i = 0; i < moMennaCount; i++) bag.push('mo_menna')
  for (const r of specialRoles) bag.push(r)
  while (bag.length < count) bag.push('citizen')
  return bag.slice(0, count)
}
function pickMostCommon(targets: string[]): string | null {
  if (!targets.length) return null
  const counts = new Map<string, number>(); let best: string | null = null; let bestC = 0
  for (const t of targets) { const c = (counts.get(t) ?? 0) + 1; counts.set(t, c); if (c >= bestC) { bestC = c; best = t } }
  return best
}
function checkWin(players: { role: RoleId; alive: boolean }[]) {
  const alive = players.filter((p) => p.alive)
  const moAlive = alive.filter((p) => ROLES[p.role].team === 'mo_menna').length
  const others = alive.length - moAlive
  if (moAlive === 0) return { over: true, winner: 'menna' as Team }
  if (moAlive >= others) return { over: true, winner: 'mo_menna' as Team }
  return { over: false, winner: null }
}

// ---- عميل الخدمة ----------------------------------------------------------
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

function randomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // بلا أحرف ملتبسة
  let s = ''
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

// جلب لاعب عبر الرمز السري لجهازه، مع التأكد من الغرفة
async function playerByDevice(roomId: string, device: string) {
  const { data } = await supabase
    .from('player_secrets')
    .select('player_id, role, team, private_log, players!inner(id, is_host, alive, name)')
    .eq('room_id', roomId)
    .eq('device_id', device)
    .maybeSingle()
  return data as
    | { player_id: string; role: RoleId | null; team: Team | null; private_log: unknown[]; players: { id: string; is_host: boolean; alive: boolean; name: string } }
    | null
}

async function requireHost(roomId: string, device: string) {
  const me = await playerByDevice(roomId, device)
  if (!me || !me.players.is_host) throw new Error('هذه العملية للمضيف فقط.')
  return me
}

// =============================================================================
// المعالِج الرئيسي
// =============================================================================
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { action, ...p } = await req.json()
    switch (action) {
      case 'create_room':   return await createRoom(p)
      case 'join_room':     return await joinRoom(p)
      case 'get_me':        return await getMe(p)
      case 'update_settings': return await updateSettings(p)
      case 'start_game':    return await startGame(p)
      case 'begin_night':   return await beginNight(p)
      case 'night_action':  return await nightAction(p)
      case 'resolve_night': return await resolveNight(p)
      case 'begin_vote':    return await beginVote(p)
      case 'cast_vote':     return await castVote(p)
      case 'resolve_vote':  return await resolveVote(p)
      case 'next_round':    return await nextRound(p)
      case 'get_summary':   return await getSummary(p)
      default:              return err('إجراء غير معروف: ' + action)
    }
  } catch (e) {
    return err((e as Error).message ?? 'خطأ غير متوقع', 400)
  }
})

// ---- إنشاء غرفة -----------------------------------------------------------
async function createRoom(p: any) {
  const { device, name, settings, theme } = p
  if (!device || !name) return err('الاسم ورمز الجهاز مطلوبان.')
  let code = randomCode()
  for (let i = 0; i < 5; i++) {
    const { data: exists } = await supabase.from('rooms').select('id').eq('code', code).maybeSingle()
    if (!exists) break
    code = randomCode()
  }
  const { data: room, error: rErr } = await supabase
    .from('rooms')
    .insert({ code, theme: theme ?? 'classic', settings: settings ?? {}, phase: 'lobby', status: 'lobby' })
    .select()
    .single()
  if (rErr) return err(rErr.message)
  const { data: player, error: pErr } = await supabase
    .from('players')
    .insert({ room_id: room.id, name, is_host: true, seat: 0 })
    .select()
    .single()
  if (pErr) return err(pErr.message)
  await supabase.from('player_secrets').insert({ player_id: player.id, room_id: room.id, device_id: device })
  return json({ room_id: room.id, code, player_id: player.id })
}

// ---- الانضمام لغرفة -------------------------------------------------------
async function joinRoom(p: any) {
  const { code, device, name } = p
  if (!code || !device || !name) return err('البيانات ناقصة.')
  const { data: room } = await supabase.from('rooms').select('*').eq('code', String(code).toUpperCase()).maybeSingle()
  if (!room) return err('لا توجد غرفة بهذا الرمز.', 404)
  if (room.status !== 'lobby') return err('بدأت اللعبة بالفعل، لا يمكن الانضمام.')

  // إن كان الجهاز منضمًّا مسبقًا، أعِد نفس اللاعب
  const existing = await playerByDevice(room.id, device)
  if (existing) return json({ room_id: room.id, player_id: existing.player_id })

  const { count } = await supabase.from('players').select('id', { count: 'exact', head: true }).eq('room_id', room.id)
  const { data: player, error: pErr } = await supabase
    .from('players')
    .insert({ room_id: room.id, name, is_host: false, seat: count ?? 0 })
    .select()
    .single()
  if (pErr) return err(pErr.message)
  await supabase.from('player_secrets').insert({ player_id: player.id, room_id: room.id, device_id: device })
  return json({ room_id: room.id, player_id: player.id })
}

// ---- بيانات اللاعب الخاصة --------------------------------------------------
async function getMe(p: any) {
  const { room_id, device } = p
  const me = await playerByDevice(room_id, device)
  if (!me) return err('لست منضمًّا لهذه الغرفة.', 404)

  // زملاء الفريق يظهرون لأعضاء «مو مننا» فقط
  let allies: { id: string; name: string }[] = []
  if (me.team === 'mo_menna') {
    const { data } = await supabase
      .from('player_secrets')
      .select('player_id, players!inner(name)')
      .eq('room_id', room_id)
      .eq('team', 'mo_menna')
    allies = (data ?? [])
      .filter((s: any) => s.player_id !== me.player_id)
      .map((s: any) => ({ id: s.player_id, name: s.players.name }))
  }

  return json({
    player_id: me.player_id,
    is_host: me.players.is_host,
    name: me.players.name,
    alive: me.players.alive,
    role: me.role,
    team: me.team,
    private_log: me.private_log,
    allies,
  })
}

// ---- تعديل الإعدادات (المضيف) ---------------------------------------------
async function updateSettings(p: any) {
  const { room_id, device, settings, theme } = p
  await requireHost(room_id, device)
  const patch: Record<string, unknown> = {}
  if (settings) patch.settings = settings
  if (theme) patch.theme = theme
  const { error } = await supabase.from('rooms').update(patch).eq('id', room_id).eq('status', 'lobby')
  if (error) return err(error.message)
  return json({ ok: true })
}

// ---- بدء اللعبة: توزيع الأدوار سرًّا --------------------------------------
async function startGame(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  const { data: room } = await supabase.from('rooms').select('*').eq('id', room_id).single()
  if (room.status !== 'lobby') return err('اللعبة بدأت بالفعل.')
  const { data: players } = await supabase.from('players').select('id').eq('room_id', room_id).order('seat')
  if (!players || players.length < 4) return err('يلزم 4 لاعبين على الأقل.')

  const s = room.settings ?? {}
  const moMennaCount = s.moMennaCount ?? 1
  const specialRoles: RoleId[] = s.specialRoles ?? []
  const bag = buildRoleBag(players.length, moMennaCount, specialRoles)
  const seed = Date.now() ^ Math.floor(Math.random() * 1e9)
  const rnd = mulberry32(seed)
  const roles = shuffle(bag, rnd)
  const ids = shuffle(players.map((x: any) => x.id), rnd)

  for (let i = 0; i < ids.length; i++) {
    const role = roles[i]
    await supabase
      .from('player_secrets')
      .update({ role, team: ROLES[role].team, private_log: [] })
      .eq('player_id', ids[i])
  }
  await supabase.from('players').update({ alive: true, acted: false }).eq('room_id', room_id)
  await supabase
    .from('rooms')
    .update({ status: 'playing', phase: 'role_reveal', round: 1, winner: null, state: {} })
    .eq('id', room_id)
  return json({ ok: true })
}

// ---- بدء الليل ------------------------------------------------------------
async function beginNight(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  await supabase.from('players').update({ acted: false }).eq('room_id', room_id)
  await supabase.from('rooms').update({ phase: 'night' }).eq('id', room_id)
  return json({ ok: true })
}

// ---- إرسال حركة ليلية ------------------------------------------------------
async function nightAction(p: any) {
  const { room_id, device, type, target_id } = p
  const me = await playerByDevice(room_id, device)
  if (!me) return err('لست في هذه الغرفة.', 404)
  if (!me.players.alive) return err('اللاعبون الخارجون لا يتحركون.')
  const { data: room } = await supabase.from('rooms').select('round, phase').eq('id', room_id).single()
  if (room.phase !== 'night') return err('ليست مرحلة ليل.')
  const role = me.role as RoleId
  const ability = ROLES[role]?.night
  if (!ability || ability === 'none') return err('لا تملك قدرة ليلية.')
  if (type !== ability) return err('نوع الحركة لا يطابق قدرتك.')

  await supabase.from('night_actions').upsert(
    { room_id, round: room.round, actor_id: me.player_id, type, target_id: target_id ?? null },
    { onConflict: 'room_id,round,actor_id' },
  )
  await supabase.from('players').update({ acted: true }).eq('id', me.player_id)
  return json({ ok: true })
}

// ---- حلّ الليل (المضيف) ----------------------------------------------------
async function resolveNight(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  const { data: room } = await supabase.from('rooms').select('*').eq('id', room_id).single()
  const { data: secrets } = await supabase
    .from('player_secrets')
    .select('player_id, role, team, private_log, players!inner(name, alive)')
    .eq('room_id', room_id)
  const { data: actions } = await supabase
    .from('night_actions')
    .select('actor_id, type, target_id')
    .eq('room_id', room_id)
    .eq('round', room.round)

  const byId = new Map((secrets ?? []).map((s: any) => [s.player_id, s]))
  const aliveKill = (actions ?? []).filter((a: any) => a.type === 'kill' && a.target_id && byId.get(a.target_id)?.players.alive)
  const killTarget = pickMostCommon(aliveKill.map((a: any) => a.target_id))
  const protectedIds = new Set((actions ?? []).filter((a: any) => a.type === 'protect' && a.target_id).map((a: any) => a.target_id))
  const misleaderActive = (secrets ?? []).some((s: any) => s.players.alive && s.role === 'misleader')

  const announcements: string[] = []
  const killed: string[] = []
  if (killTarget && !protectedIds.has(killTarget)) killed.push(killTarget)

  // نتائج التحقيق (سجل خاص)
  for (const a of actions ?? []) {
    if (a.type === 'investigate' && a.target_id) {
      const t = byId.get(a.target_id)
      if (!t) continue
      let isMo = t.team === 'mo_menna'
      if (misleaderActive) isMo = !isMo
      const actor = byId.get(a.actor_id)
      const msg = isMo
        ? `نتيجة تحقيقك: ${t.players.name} يبدو من فريق مو مننا!`
        : `نتيجة تحقيقك: ${t.players.name} يبدو بريئًا (من مننا).`
      if (actor) {
        const log = Array.isArray(actor.private_log) ? actor.private_log : []
        log.push({ round: room.round, message: msg })
        await supabase.from('player_secrets').update({ private_log: log }).eq('player_id', a.actor_id)
      }
    }
  }

  if (killed.length === 0) announcements.push('مرّت الليلة بسلام، لم يُستبعد أحد.')
  else {
    const names = killed.map((id) => byId.get(id)?.players.name ?? '؟').join('، ')
    announcements.push(`تم استبعاد: ${names} خلال الليل.`)
    for (const id of killed) await supabase.from('players').update({ alive: false }).eq('id', id)
  }

  // تحقّق من الفوز
  const { data: after } = await supabase
    .from('player_secrets')
    .select('role, players!inner(alive)')
    .eq('room_id', room_id)
  const win = checkWin((after ?? []).map((s: any) => ({ role: s.role, alive: s.players.alive })))

  await supabase.from('night_actions').delete().eq('room_id', room_id).eq('round', room.round)

  if (win.over) {
    await supabase.from('rooms').update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { announcements } }).eq('id', room_id)
  } else {
    await supabase.from('rooms').update({ phase: 'day', state: { announcements } }).eq('id', room_id)
  }
  return json({ ok: true, killed })
}

// ---- بدء التصويت ----------------------------------------------------------
async function beginVote(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  await supabase.from('players').update({ acted: false }).eq('room_id', room_id)
  await supabase.from('rooms').update({ phase: 'vote' }).eq('id', room_id)
  return json({ ok: true })
}

// ---- الإدلاء بالصوت -------------------------------------------------------
async function castVote(p: any) {
  const { room_id, device, target_id } = p
  const me = await playerByDevice(room_id, device)
  if (!me) return err('لست في هذه الغرفة.', 404)
  if (!me.players.alive) return err('اللاعبون الخارجون لا يصوّتون.')
  const { data: room } = await supabase.from('rooms').select('round, phase').eq('id', room_id).single()
  if (room.phase !== 'vote') return err('ليست مرحلة تصويت.')
  await supabase.from('votes').upsert(
    { room_id, round: room.round, voter_id: me.player_id, target_id: target_id ?? null },
    { onConflict: 'room_id,round,voter_id' },
  )
  await supabase.from('players').update({ acted: true }).eq('id', me.player_id)
  return json({ ok: true })
}

// ---- حلّ التصويت (المضيف) --------------------------------------------------
async function resolveVote(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  const { data: room } = await supabase.from('rooms').select('*').eq('id', room_id).single()
  const { data: players } = await supabase
    .from('player_secrets')
    .select('player_id, role, players!inner(name, alive)')
    .eq('room_id', room_id)
  const { data: votes } = await supabase
    .from('votes')
    .select('voter_id, target_id')
    .eq('room_id', room_id)
    .eq('round', room.round)

  const aliveSet = new Set((players ?? []).filter((s: any) => s.players.alive).map((s: any) => s.player_id))
  const counts = new Map<string, number>()
  for (const v of votes ?? []) {
    if (!v.target_id || !aliveSet.has(v.target_id)) continue
    counts.set(v.target_id, (counts.get(v.target_id) ?? 0) + 1)
  }
  const nameById = new Map((players ?? []).map((s: any) => [s.player_id, s.players.name]))
  const roleById = new Map((players ?? []).map((s: any) => [s.player_id, s.role]))
  const tally = Array.from(counts.entries())
    .map(([id, count]) => ({ id, name: nameById.get(id), count }))
    .sort((a, b) => b.count - a.count)

  const tieRule = room.settings?.tieRule ?? 'no_elimination'
  let eliminated: string | null = null
  let tie = false
  if (tally.length) {
    const top = tally[0].count
    const leaders = tally.filter((t) => t.count === top)
    tie = leaders.length > 1
    if (tie) eliminated = tieRule === 'random' ? leaders[Math.floor(Math.random() * leaders.length)].id : null
    else eliminated = leaders[0].id
  }

  const revealRole = room.settings?.revealRoleOnElimination ?? true
  const result: any = { tally, tie, eliminated: null }
  if (eliminated) {
    await supabase.from('players').update({ alive: false }).eq('id', eliminated)
    result.eliminated = {
      name: nameById.get(eliminated),
      role: revealRole ? roleById.get(eliminated) : null,
    }
  }
  await supabase.from('votes').delete().eq('room_id', room_id).eq('round', room.round)

  const { data: after } = await supabase
    .from('player_secrets')
    .select('role, players!inner(alive)')
    .eq('room_id', room_id)
  const win = checkWin((after ?? []).map((s: any) => ({ role: s.role, alive: s.players.alive })))

  if (win.over) {
    await supabase.from('rooms').update({ phase: 'gameover', status: 'ended', winner: win.winner, state: { vote: result } }).eq('id', room_id)
  } else {
    await supabase.from('rooms').update({ phase: 'reveal', state: { vote: result } }).eq('id', room_id)
  }
  return json({ ok: true, result })
}

// ---- الجولة التالية (المضيف) ----------------------------------------------
async function nextRound(p: any) {
  const { room_id, device } = p
  await requireHost(room_id, device)
  const { data: room } = await supabase.from('rooms').select('round, status').eq('id', room_id).single()
  if (room.status === 'ended') return err('انتهت اللعبة.')
  await supabase.from('players').update({ acted: false }).eq('room_id', room_id)
  await supabase.from('rooms').update({ phase: 'night', round: room.round + 1, state: {} }).eq('id', room_id)
  return json({ ok: true })
}

// ---- ملخّص نهاية اللعبة (كشف كل الأدوار بعد الانتهاء) ---------------------
async function getSummary(p: any) {
  const { room_id } = p
  const { data: room } = await supabase.from('rooms').select('status, winner').eq('id', room_id).single()
  if (room.status !== 'ended') return err('اللعبة لم تنتهِ بعد.')
  const { data } = await supabase
    .from('player_secrets')
    .select('role, team, players!inner(name, alive, seat)')
    .eq('room_id', room_id)
  const roster = (data ?? [])
    .map((s: any) => ({ name: s.players.name, role: s.role, team: s.team, alive: s.players.alive, seat: s.players.seat }))
    .sort((a: any, b: any) => a.seat - b.seat)
  return json({ winner: room.winner, roster })
}
