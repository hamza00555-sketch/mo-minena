import { doc, getDoc, getDocs, collection, orderBy, query } from 'firebase/firestore'
import { callGame, db } from './firebase'
import type { GameSettings, Phase, RoleId, Team } from '../game/types'

// طبقة الواجهة البرمجية — تغلّف نداءات Cloud Function وقراءة الحالة العامة من Firestore.
// Client API: wraps the callable Cloud Function and public-state reads from Firestore.
// ملاحظة: معرّف الغرفة هو نفسه رمزها، وهوية اللاعب هي uid المصادقة المجهولة.

export interface RoomRow {
  id: string // = code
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
  id: string // = uid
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

export const api = {
  createRoom(name: string, settings: GameSettings, theme: string) {
    return callGame<{ room_id: string; code: string; player_id: string }>('create_room', { name, settings, theme })
  },
  joinRoom(code: string, name: string) {
    return callGame<{ room_id: string; player_id: string }>('join_room', { code, name })
  },
  getMe(roomId: string) {
    return callGame<MeInfo>('get_me', { room_id: roomId })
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

  // قراءة الحالة العامة مباشرة من Firestore (القواعد تسمح بالقراءة فقط)
  async fetchRoom(roomId: string): Promise<RoomRow | null> {
    const snap = await getDoc(doc(db, 'rooms', roomId))
    if (!snap.exists()) return null
    return { id: snap.id, ...(snap.data() as Omit<RoomRow, 'id'>) }
  },
  async fetchRoomByCode(code: string): Promise<RoomRow | null> {
    return this.fetchRoom(code.toUpperCase())
  },
  async fetchPlayers(roomId: string): Promise<PlayerRow[]> {
    const snap = await getDocs(query(collection(db, 'rooms', roomId, 'players'), orderBy('seat')))
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerRow, 'id'>) }))
  },
}
