import { useCallback, useEffect, useRef, useState } from 'react'
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { api, type MeInfo, type PlayerRow, type RoomRow } from '../lib/api'

// خطّاف المزامنة اللحظية عبر Firestore onSnapshot: يتابع الغرفة واللاعبين،
// ويعيد جلب بيانات اللاعب الخاصة (الدور/السجل) عند تغيّر المرحلة.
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
      const m = await api.getMe(roomId)
      setMe(m)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [roomId])

  useEffect(() => {
    if (!roomId) return
    let active = true

    // بيانات اللاعب الخاصة أول مرة
    api
      .getMe(roomId)
      .then((m) => active && setMe(m))
      .catch(() => {})
      .finally(() => active && setLoading(false))

    const unsubRoom = onSnapshot(
      doc(db, 'rooms', roomId),
      (snap) => {
        if (!active) return
        if (!snap.exists()) {
          setRoom(null)
          setLoading(false)
          return
        }
        const next = { id: snap.id, ...(snap.data() as Omit<RoomRow, 'id'>) }
        setRoom(next)
        setLoading(false)
        // عند تغيّر المرحلة، أعد جلب الدور/السجل الخاص
        if (next.phase !== lastPhase.current) {
          lastPhase.current = next.phase
          api.getMe(roomId).then((m) => active && setMe(m)).catch(() => {})
        }
      },
      (e) => active && setError(e.message),
    )

    const unsubPlayers = onSnapshot(
      query(collection(db, 'rooms', roomId, 'players'), orderBy('seat')),
      (snap) => {
        if (!active) return
        setPlayers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlayerRow, 'id'>) })))
      },
    )

    return () => {
      active = false
      unsubRoom()
      unsubPlayers()
    }
  }, [roomId])

  return { room, players, me, loading, error, refresh }
}
