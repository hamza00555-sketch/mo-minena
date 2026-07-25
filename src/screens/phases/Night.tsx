import { useEffect, useMemo, useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { ROLES } from '../../game/roles'
import { api } from '../../lib/api'
import { narrate } from '../../lib/voice'
import { sceneArt } from '../../assets/roleArt'

const ACTION_LABEL: Record<string, string> = {
  kill: 'اختر من تُبعده هذه الليلة',
  protect: 'اختر من تحميه هذه الليلة',
  investigate: 'اختر من تحقّق في هويته',
}

export function NightPhase({ sync }: PhaseProps) {
  const { room, players, me } = sync
  const [selected, setSelected] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const theme = room ? getTheme(room.theme) : null

  useEffect(() => {
    if (theme) narrate(theme.narration.nightStart)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.round])

  const ability = me?.role ? ROLES[me.role].night : 'none'
  const canAct = !!me?.alive && ability !== 'none'

  const targets = useMemo(() => {
    const alive = players.filter((p) => p.alive)
    if (ability === 'protect') return alive // يجوز حماية النفس
    return alive.filter((p) => p.id !== me?.player_id)
  }, [players, ability, me?.player_id])

  if (!room || !me || !theme) return null
  const isHost = me.is_host
  const actedCount = players.filter((p) => p.acted).length

  const submit = async () => {
    if (!selected) return
    setBusy(true)
    setErr(null)
    try {
      await api.nightAction(room.id, ability, selected)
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
      await api.resolveNight(room.id)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="scene fade">
        <img src={sceneArt.night} alt="" />
        <div className="scene-title">
          <div className="moon">🌙</div>
          <h2>{theme.teamNames.menna} نيام…</h2>
        </div>
      </div>
      <p className="muted center" style={{ marginTop: -4 }}>{theme.narration.nightStart}</p>

      {err && <div className="error">{err}</div>}

      {canAct ? (
        <div className="card fade">
          <div className="section-title">{ACTION_LABEL[ability] ?? 'قدرتك الليلية'}</div>
          {targets.map((p) => (
            <div
              key={p.id}
              className={`player-row ${selected === p.id ? '' : ''}`}
              style={{
                borderColor: selected === p.id ? 'var(--accent)' : undefined,
                background: selected === p.id ? 'rgba(124,92,255,0.15)' : undefined,
                cursor: 'pointer',
              }}
              onClick={() => setSelected(p.id)}
            >
              <div className="avatar">{p.name.charAt(0)}</div>
              <span className="pname">{p.name}</span>
              {selected === p.id && <span className="badge acted">✓</span>}
            </div>
          ))}
          <button className="btn" style={{ marginTop: 12 }} disabled={!selected || busy} onClick={submit}>
            {sent ? 'تم — يمكنك التعديل' : busy ? '…' : 'تأكيد'}
          </button>
          {sent && <p className="muted center">تم إرسال حركتك سرًّا.</p>}
        </div>
      ) : (
        <div className="card center fade">
          <p className="muted">
            {me.alive
              ? 'أغمض عينيك… أصحاب القدرات يتحركون الآن.'
              : 'أنت خارج اللعبة، تابع بصمت.'}
          </p>
        </div>
      )}

      {isHost && (
        <>
          <p className="muted center">أرسل {actedCount} لاعب حركته حتى الآن.</p>
          <button className="btn" disabled={busy} onClick={resolve}>
            {busy ? 'جارٍ حساب نتائج الليل…' : 'حلّ الليل وأعلن الصباح ☀️'}
          </button>
        </>
      )}
    </>
  )
}
