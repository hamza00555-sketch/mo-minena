import { callGame, supabase } from './supabase'
import { getDeviceId } from './device'
import type { GameSettings, Phase, RoleId, Team } from '../game/types'

// طبقة الواجهة البرمجية للعبة — تغلّف نداءات Edge Function وقراءة الحالة العامة.
// Client API layer wrapping the Edge Function and public-state reads.

export interface RoomRow {
  id: string
  code: string
  status: 'lobby' | 'playing' | 'ended'
  phase: Phase
  round: number
  theme: string
  settings: GameSettings
  state: RoomState
  winner: Team | null
  phase_ends_at: string | null
}

export interface RoomState {
  announcements?: string[]
  vote?: {
    tally: { id: string; name: string; count: number }[]
    tie: boolean
    eliminated: { name: string; role: RoleId | null } | null
  }
}

export interface PlayerRow {
  id: string
  room_id: string
  name: string
  alive: boolean
  is_host: boolean
  seat: number
  connected: boolean
  acted: boolean
}

export interface MeInfo {
  player_id: string
  is_host: boolean
  name: string
  alive: boolean
  role: RoleId | null
  team: Team | null
  private_log: { round: number; message: string }[]
  allies: { id: string; name: string }[]
}

export const api = {
  createRoom(name: string, settings: GameSettings, theme: string) {
    return callGame<{ room_id: string; code: string; player_id: string }>('create_room', {
      device: getDeviceId(),
      name,
      settings,
      theme,
    })
  },
  joinRoom(code: string, name: string) {
    return callGame<{ room_id: string; player_id: string }>('join_room', {
      device: getDeviceId(),
      code,
      name,
    })
  },
  getMe(roomId: string) {
    return callGame<MeInfo>('get_me', { room_id: roomId, device: getDeviceId() })
  },
  updateSettings(roomId: string, settings: GameSettings, theme: string) {
    return callGame('update_settings', { room_id: roomId, device: getDeviceId(), settings, theme })
  },
  startGame(roomId: string) {
    return callGame('start_game', { room_id: roomId, device: getDeviceId() })
  },
  beginNight(roomId: string) {
    return callGame('begin_night', { room_id: roomId, device: getDeviceId() })
  },
  nightAction(roomId: string, type: string, targetId: string | null) {
    return callGame('night_action', { room_id: roomId, device: getDeviceId(), type, target_id: targetId })
  },
  resolveNight(roomId: string) {
    return callGame('resolve_night', { room_id: roomId, device: getDeviceId() })
  },
  beginVote(roomId: string) {
    return callGame('begin_vote', { room_id: roomId, device: getDeviceId() })
  },
  castVote(roomId: string, targetId: string | null) {
    return callGame('cast_vote', { room_id: roomId, device: getDeviceId(), target_id: targetId })
  },
  resolveVote(roomId: string) {
    return callGame('resolve_vote', { room_id: roomId, device: getDeviceId() })
  },
  nextRound(roomId: string) {
    return callGame('next_round', { room_id: roomId, device: getDeviceId() })
  },
  getSummary(roomId: string) {
    return callGame<{
      winner: Team | null
      roster: { name: string; role: RoleId; team: Team; alive: boolean; seat: number }[]
    }>('get_summary', { room_id: roomId, device: getDeviceId() })
  },

  // قراءة الحالة العامة مباشرة (RLS يسمح بالقراءة فقط)
  async fetchRoom(roomId: string): Promise<RoomRow | null> {
    const { data } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle()
    return data as RoomRow | null
  },
  async fetchRoomByCode(code: string): Promise<RoomRow | null> {
    const { data } = await supabase.from('rooms').select('*').eq('code', code.toUpperCase()).maybeSingle()
    return data as RoomRow | null
  },
  async fetchPlayers(roomId: string): Promise<PlayerRow[]> {
    const { data } = await supabase.from('players').select('*').eq('room_id', roomId).order('seat')
    return (data as PlayerRow[]) ?? []
  },
}
