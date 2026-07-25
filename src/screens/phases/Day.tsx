import { useEffect, useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { Timer } from '../../components/Timer'
import { api } from '../../lib/api'
import { narrate } from '../../lib/voice'
import { sceneArt } from '../../assets/roleArt'

export function DayPhase({ sync }: PhaseProps) {
  const { room, me } = sync
  const [busy, setBusy] = useState(false)
  const theme = room ? getTheme(room.theme) : null
  const announcements = room?.state?.announcements ?? []

  useEffect(() => {
    if (theme) {
      const text = [theme.narration.dayStart, ...announcements].join('. ')
      narrate(text)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.round, room?.phase])

  if (!room || !me || !theme) return null
  const isHost = me.is_host

  const beginVote = async () => {
    setBusy(true)
    try {
      await api.beginVote(room.id)
    } finally {
      setBusy(false)
    }
  }

  const myLog = me.private_log?.filter((l) => l.round === room.round) ?? []

  return (
    <>
      <div className="scene fade">
        <img src={sceneArt.day} alt="" />
        <div className="scene-title">
          <div className="moon">☀️</div>
          <h2>أخبار الصباح</h2>
        </div>
      </div>
      <div className="card fade">
        <div className="section-title">ماذا حدث الليلة؟</div>
        {announcements.length ? (
          announcements.map((a, i) => (
            <div className="announce" key={i}>
              {a}
            </div>
          ))
        ) : (
          <p className="muted">{theme.narration.dayStart}</p>
        )}
      </div>

      {myLog.length > 0 && (
        <div className="card fade">
          <div className="section-title">معلومة خاصة بك</div>
          {myLog.map((l, i) => (
            <div className="announce" key={i} style={{ borderColor: 'var(--accent)' }}>
              {l.message}
            </div>
          ))}
        </div>
      )}

      <div className="card fade">
        <div className="section-title">وقت النقاش</div>
        <Timer
          seconds={room.settings.discussionSeconds}
          onDone={() => {
            if (isHost) void beginVote()
          }}
        />
        <p className="muted center">ناقشوا، اتّهموا، دافعوا… ثم صوّتوا.</p>
      </div>

      {isHost ? (
        <button className="btn" disabled={busy} onClick={beginVote}>
          {busy ? '…' : 'ابدأ التصويت 🗳️'}
        </button>
      ) : (
        <p className="muted center">سيبدأ المضيف التصويت عند انتهاء النقاش.</p>
      )}
    </>
  )
}
