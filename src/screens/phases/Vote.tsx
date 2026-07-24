import { useEffect, useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { Timer } from '../../components/Timer'
import { api } from '../../lib/api'
import { narrate } from '../../lib/voice'

export function VotePhase({ sync }: PhaseProps) {
  const { room, players, me } = sync
  const [selected, setSelected] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const theme = room ? getTheme(room.theme) : null

  useEffect(() => {
    if (theme) narrate(theme.narration.voteStart)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.round])

  if (!room || !me || !theme) return null
  const isHost = me.is_host
  const alive = players.filter((p) => p.alive)
  const votedCount = players.filter((p) => p.acted).length

  const cast = async (targetId: string | null) => {
    setSelected(targetId)
    setBusy(true)
    setErr(null)
    try {
      await api.castVote(room.id, targetId)
      setSent(true)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const resolve = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api.resolveVote(room.id)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="card fade">
        <div className="section-title">التصويت</div>
        <p className="muted">{theme.narration.voteStart}</p>
      </div>

      {err && <div className="error">{err}</div>}

      {me.alive ? (
        <div className="card fade">
          {alive.map((p) => (
            <div
              key={p.id}
              className="player-row"
              style={{
                borderColor: selected === p.id ? 'var(--danger)' : undefined,
                background: selected === p.id ? 'rgba(239,68,68,0.15)' : undefined,
                cursor: 'pointer',
              }}
              onClick={() => cast(p.id)}
            >
              <div className="avatar">{p.name.charAt(0)}</div>
              <span className="pname">{p.name}</span>
              {p.id === me.player_id && <span className="badge">أنت</span>}
              {selected === p.id && <span className="badge" style={{ color: 'var(--danger)' }}>صوتك</span>}
            </div>
          ))}
          <button className="btn secondary" style={{ marginTop: 12 }} disabled={busy} onClick={() => cast(null)}>
            امتناع / تخطّي
          </button>
          {sent && <p className="muted center">تم تسجيل صوتك سرًّا — يمكنك تغييره.</p>}
        </div>
      ) : (
        <div className="card center fade">
          <p className="muted">أنت خارج اللعبة، لا يمكنك التصويت.</p>
        </div>
      )}

      <div className="card fade">
        <Timer
          seconds={room.settings.voteSeconds}
          onDone={() => {
            if (isHost) void resolve()
          }}
        />
        <p className="muted center">صوّت {votedCount} من {alive.length}.</p>
      </div>

      {isHost ? (
        <button className="btn danger" disabled={busy} onClick={resolve}>
          {busy ? 'جارٍ الفرز…' : 'أغلق التصويت وأظهر النتيجة'}
        </button>
      ) : (
        <p className="muted center">سيُغلق المضيف التصويت ويعلن النتيجة.</p>
      )}
    </>
  )
}
