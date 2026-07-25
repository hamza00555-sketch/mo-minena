import { useState } from 'react'
import { useGame } from '../state/useGame'
import { getTheme } from '../game/themes'
import { logoArt } from '../assets/roleArt'
import { isNarratorEnabled, setNarratorEnabled, stopNarration } from '../lib/voice'
import { Lobby } from './phases/Lobby'
import { RoleReveal } from './phases/RoleReveal'
import { NightPhase } from './phases/Night'
import { DayPhase } from './phases/Day'
import { VotePhase } from './phases/Vote'
import { RevealResult } from './phases/RevealResult'
import { GameOver } from './phases/GameOver'

export interface PhaseProps {
  sync: ReturnType<typeof useGame>
  onLeave: () => void
}

export function GameRoom({ roomId, onLeave }: { roomId: string; onLeave: () => void }) {
  const sync = useGame(roomId)
  const { room, loading, error, me } = sync

  if (loading && !room) {
    return (
      <div className="card center fade">
        <p className="muted">جارٍ الاتصال بالغرفة…</p>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="card fade">
        <div className="error">تعذّر العثور على الغرفة. ربما انتهت أو حُذفت.</div>
        <button className="btn secondary" style={{ marginTop: 12 }} onClick={onLeave}>
          العودة للرئيسية
        </button>
      </div>
    )
  }

  const theme = getTheme(room.theme)

  const props: PhaseProps = { sync, onLeave }

  return (
    <>
      <Header room={room} theme={theme} meAlive={me?.alive ?? true} onLeave={onLeave} />
      {error && <div className="error">{error}</div>}
      {room.phase === 'lobby' && <Lobby {...props} />}
      {room.phase === 'role_reveal' && <RoleReveal {...props} />}
      {room.phase === 'night' && <NightPhase {...props} />}
      {room.phase === 'day' && <DayPhase {...props} />}
      {room.phase === 'vote' && <VotePhase {...props} />}
      {room.phase === 'reveal' && <RevealResult {...props} />}
      {room.phase === 'gameover' && <GameOver {...props} />}
    </>
  )
}

const PHASE_LABEL: Record<string, string> = {
  lobby: 'الردهة',
  role_reveal: 'توزيع الأدوار',
  night: 'الليل',
  day: 'النهار',
  vote: 'التصويت',
  reveal: 'النتيجة',
  gameover: 'انتهت اللعبة',
}

function Header({
  room,
  theme,
  meAlive,
  onLeave,
}: {
  room: ReturnType<typeof useGame>['room']
  theme: ReturnType<typeof getTheme>
  meAlive: boolean
  onLeave: () => void
}) {
  if (!room) return null
  return (
    <div className="fade" style={{ paddingBottom: 0 }}>
      <div className="topbar">
        <button className="link" onClick={onLeave}>
          ← خروج
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img
            src={logoArt}
            alt=""
            style={{ width: 30, height: 30, borderRadius: 9, objectFit: 'cover' }}
          />
          <span className="wm">مو مننا</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <MuteButton />
          <span className="badge">
            {theme.emoji} {theme.name}
          </span>
        </div>
      </div>
      {room.phase !== 'lobby' && (
        <div className="pill-row" style={{ marginTop: 10 }}>
          <span className="stat">الجولة {room.round}</span>
          <span className="stat">{PHASE_LABEL[room.phase]}</span>
          {!meAlive && <span className="stat" style={{ color: 'var(--danger)' }}>خارج اللعبة</span>}
        </div>
      )}
    </div>
  )
}

function MuteButton() {
  const [on, setOn] = useState(isNarratorEnabled())
  const toggle = () => {
    const next = !on
    setOn(next)
    setNarratorEnabled(next)
    if (!next) stopNarration()
  }
  return (
    <button
      className="icon-btn"
      onClick={toggle}
      aria-label={on ? 'كتم الراوي' : 'تشغيل الراوي'}
      title={on ? 'الراوي يعمل' : 'الراوي مكتوم'}
    >
      {on ? '🔊' : '🔇'}
    </button>
  )
}
