import { useState } from 'react'
import { isConfigured } from './lib/supabase'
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

  if (!isConfigured) return <NotConfigured />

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

function NotConfigured() {
  return (
    <div className="app">
      <div className="brand">
        <div className="logo">مو مننا</div>
      </div>
      <div className="card">
        <div className="section-title">الإعداد مطلوب</div>
        <p className="muted">
          لم يتم ضبط اتصال Supabase بعد. انسخ ملف <code>.env.example</code> إلى <code>.env</code> واملأ
          <code> VITE_SUPABASE_URL</code> و<code>VITE_SUPABASE_ANON_KEY</code> من مشروعك في Supabase، ثم أعد
          تشغيل التطبيق.
        </p>
      </div>
    </div>
  )
}
