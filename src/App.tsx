import { useState } from 'react'
import { Home } from './screens/Home'
import { GameRoom } from './screens/GameRoom'

const ROOM_KEY = 'mo_menna_room_id'

export function App() {
  const [roomId, setRoomId] = useState<string | null>(() => localStorage.getItem(ROOM_KEY))

  const enterRoom = (id: string) => {
    localStorage.setItem(ROOM_KEY, id)
    setRoomId(id)
  }
  const leaveRoom = () => {
    localStorage.removeItem(ROOM_KEY)
    setRoomId(null)
  }

  return (
    <div className="app">
      {roomId ? (
        <GameRoom roomId={roomId} onLeave={leaveRoom} />
      ) : (
        <Home onEnter={enterRoom} />
      )}
    </div>
  )
}
