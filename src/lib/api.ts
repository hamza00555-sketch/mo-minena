import { callGame } from './backend'
import type { GameSettings, Phase, RoleId, Team } from '../game/types'

// طبقة الواجهة البرمجية — كل شيء يمرّ عبر دالة الخادم الآمنة (/api/game).
// Client API — everything goes through the secure serverless function.
// معرّف الغرفة = رمزها، وهوية اللاعب = رمز الجهاز السرّي.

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
  name: string
  alive: boolean
  is_host: boolean
  seat: number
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

export interface GameState {
  room: RoomRow | null
  players: PlayerRow[]
  me: MeInfo | null
}

export const api = {
  createRoom(name: string, settings: GameSettings, theme: string) {
    return callGame<{ room_id: string; code: string; player_id: string }>('create_room', { name, settings, theme })
  },
  joinRoom(code: string, name: string) {
    return callGame<{ room_id: string; player_id: string }>('join_room', { code, name })
  },
  getState(roomId: string) {
    return callGame<GameState>('get_state', { room_id: roomId })
  },
  // استطلاع خفيف (قراءة واحدة) لاكتشاف التغيّر قبل جلب الحالة الكاملة
  poll(roomId: string) {
    return callGame<{ exists: boolean; phase?: Phase; round?: number; status?: string; rev?: number }>('poll', {
      room_id: roomId,
    })
  },
  updateSettings(roomId: string, settings: GameSettings, theme: string) {
    return callGame('update_settings', { room_id: roomId, settings, theme })
  },
  startGame(roomId: string) {
    return callGame('start_game', { room_id: roomId })
  },
  beginNight(roomId: string) {
    return callGame('begin_night', { room_id: roomId })
  },
  nightAction(roomId: string, type: string, targetId: string | null) {
    return callGame('night_action', { room_id: roomId, type, target_id: targetId })
  },
  resolveNight(roomId: string) {
    return callGame('resolve_night', { room_id: roomId })
  },
  beginVote(roomId: string) {
    return callGame('begin_vote', { room_id: roomId })
  },
  castVote(roomId: string, targetId: string | null) {
    return callGame('cast_vote', { room_id: roomId, target_id: targetId })
  },
  resolveVote(roomId: string) {
    return callGame('resolve_vote', { room_id: roomId })
  },
  nextRound(roomId: string) {
    return callGame('next_round', { room_id: roomId })
  },
  getSummary(roomId: string) {
    return callGame<{
      winner: Team | null
      roster: { name: string; role: RoleId; team: Team; alive: boolean; seat: number }[]
    }>('get_summary', { room_id: roomId })
  },
}
