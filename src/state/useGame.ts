import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { api, type MeInfo, type PlayerRow, type RoomRow } from '../lib/api'

// خطّاف المزامنة اللحظية: يشترك في تغييرات الغرفة واللاعبين ويحدّث الحالة.
// Realtime sync hook: subscribes to room/players changes and refreshes state.

export interface GameSync {
  room: RoomRow | null
  players: PlayerRow[]
  me: MeInfo | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export function useGame(roomId: string | null): GameSync {
  const [room, setRoom] = useState<RoomRow | null>(null)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [me, setMe] = useState<MeInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const lastPhase = useRef<string>('')

  const refresh = useCallback(async () => {
    if (!roomId) return
    try {
      const [r, pl, m] = await Promise.all([
        api.fetchRoom(roomId),
        api.fetchPlayers(roomId),
        api.getMe(roomId).catch(() => null),
      ])
      setRoom(r)
      setPlayers(pl)
      setMe(m)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [roomId])

  useEffect(() => {
    if (!roomId) return
    let active = true
    void refresh()

    const channel = supabase
      .channel(`room:${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, (payload) => {
        if (!active) return
        const next = payload.new as RoomRow
        setRoom(next)
        // إذا تغيّرت المرحلة، أعد جلب البيانات الخاصة (الدور/السجل)
        if (next.phase !== lastPhase.current) {
          lastPhase.current = next.phase
          api.getMe(roomId).then((m) => active && setMe(m)).catch(() => {})
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` }, () => {
        if (!active) return
        api.fetchPlayers(roomId).then((pl) => active && setPlayers(pl)).catch(() => {})
      })
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [roomId, refresh])

  return { room, players, me, loading, error, refresh }
}
