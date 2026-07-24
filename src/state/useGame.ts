import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type MeInfo, type PlayerRow, type RoomRow } from '../lib/api'

// خطّاف المزامنة عبر الاستطلاع الدوري (polling) لدالة الخادم.
// كل ~1.5 ثانية يجلب الحالة المجمّعة (الغرفة + اللاعبون + بياناتي الخاصة).
// Polling sync hook: fetches aggregate state every ~1.5s.
export interface GameSync {
  room: RoomRow | null
  players: PlayerRow[]
  me: MeInfo | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const POLL_MS = 1500

export function useGame(roomId: string | null): GameSync {
  const [room, setRoom] = useState<RoomRow | null>(null)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [me, setMe] = useState<MeInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  const pull = useCallback(async () => {
    if (!roomId || busy.current) return
    busy.current = true
    try {
      const s = await api.getState(roomId)
      setRoom(s.room)
      setPlayers(s.players)
      setMe(s.me)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [roomId])

  useEffect(() => {
    if (!roomId) return
    let active = true
    setLoading(true)
    void pull()
    const t = setInterval(() => {
      if (active) void pull()
    }, POLL_MS)
    // حدّث فورًا عند العودة للتطبيق
    const onVisible = () => document.visibilityState === 'visible' && pull()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [roomId, pull])

  return { room, players, me, loading, error, refresh: pull }
}
