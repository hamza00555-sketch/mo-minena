import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type MeInfo, type PlayerRow, type RoomRow } from '../lib/api'

// خطّاف المزامنة على مرحلتين لتوفير قراءات قاعدة البيانات:
//  1) استطلاع خفيف كل ~2.5ث يقرأ عدّاد التغيير (rev) للغرفة فقط (قراءة واحدة).
//  2) لا يُجلب كامل الحالة (الغرفة + اللاعبون + بياناتي) إلا عند تغيّر rev.
// هذا يبقي الاستهلاك ضمن الحصة المجانية حتى في الجلسات الطويلة.
export interface GameSync {
  room: RoomRow | null
  players: PlayerRow[]
  me: MeInfo | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const POLL_MS = 2500

export function useGame(roomId: string | null): GameSync {
  const [room, setRoom] = useState<RoomRow | null>(null)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [me, setMe] = useState<MeInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const lastRev = useRef<number>(-1)

  const pull = useCallback(async () => {
    if (!roomId) return
    try {
      const s = await api.getState(roomId)
      setRoom(s.room)
      setPlayers(s.players)
      setMe(s.me)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [roomId])

  const tick = useCallback(async () => {
    if (!roomId || busy.current) return
    busy.current = true
    try {
      const p = await api.poll(roomId)
      if (!p.exists) {
        setRoom(null)
        setLoading(false)
        return
      }
      const rev = p.rev ?? 0
      if (rev !== lastRev.current) {
        lastRev.current = rev
        await pull()
      }
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      busy.current = false
    }
  }, [roomId, pull])

  useEffect(() => {
    if (!roomId) return
    let active = true
    lastRev.current = -1
    setLoading(true)
    void tick()
    const t = setInterval(() => {
      if (active) void tick()
    }, POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [roomId, tick])

  // refresh يفرض جلبًا كاملًا (بعد أفعال المضيف مثلًا)
  const refresh = useCallback(async () => {
    lastRev.current = -1
    await pull()
  }, [pull])

  return { room, players, me, loading, error, refresh }
}
