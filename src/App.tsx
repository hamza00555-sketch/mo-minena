import { useEffect, useState } from 'react'
import { ensureAuth, isConfigured } from './lib/firebase'
import { Home } from './screens/Home'
import { GameRoom } from './screens/GameRoom'

const ROOM_KEY = 'mo_menna_room_id'

export function App() {
  const [roomId, setRoomId] = useState<string | null>(() => localStorage.getItem(ROOM_KEY))

  // تسجيل دخول مجهول مبكرًا حتى تكون الهوية جاهزة قبل أي نداء
  useEffect(() => {
    if (isConfigured) ensureAuth().catch(() => {})
  }, [])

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
          لم يتم ضبط اتصال Firebase بعد. انسخ ملف <code>.env.example</code> إلى <code>.env</code> واملأ
          قيم إعداد مشروعك في Firebase (<code>VITE_FIREBASE_*</code>)، ثم أعد تشغيل التطبيق.
        </p>
      </div>
    </div>
  )
}
