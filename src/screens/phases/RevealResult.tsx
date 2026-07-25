import { useEffect, useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { ROLE_ART } from '../../assets/roleArt'
import { api } from '../../lib/api'
import { narrate } from '../../lib/voice'

export function RevealResult({ sync }: PhaseProps) {
  const { room, me } = sync
  const [busy, setBusy] = useState(false)
  const theme = room ? getTheme(room.theme) : null
  const vote = room?.state?.vote

  useEffect(() => {
    if (!vote) return
    if (vote.eliminated) narrate(`تم إخراج ${vote.eliminated.name}.`)
    else if (vote.tie) narrate('تعادلت الأصوات، لم يخرج أحد.')
    else narrate('لم يخرج أحد هذه الجولة.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.round, room?.phase])

  if (!room || !me || !theme) return null
  const isHost = me.is_host

  const next = async () => {
    setBusy(true)
    try {
      await api.nextRound(room.id)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="card reveal-card fade">
        <div className="section-title">نتيجة التصويت</div>
        {vote?.eliminated ? (
          <>
            {vote.eliminated.role ? (
              <img className="role-art" src={ROLE_ART[vote.eliminated.role]} alt="" />
            ) : (
              <div className="reveal-emoji">🚪</div>
            )}
            <div className="reveal-role">{vote.eliminated.name}</div>
            {vote.eliminated.role ? (
              <div className={`reveal-team team-${roleTeamOf(vote.eliminated.role)}`}>
                كان: {theme.roleNames[vote.eliminated.role]}
              </div>
            ) : (
              <p className="muted">لم يُكشف دوره.</p>
            )}
            <p>خرج من الجولة بأعلى الأصوات.</p>
          </>
        ) : (
          <>
            <div className="reveal-emoji">🤝</div>
            <h2>{vote?.tie ? 'تعادلت الأصوات' : 'لم يخرج أحد'}</h2>
            <p className="muted">تستمر اللعبة، والشكوك تكبر…</p>
          </>
        )}
      </div>

      {vote?.tally && vote.tally.length > 0 && (
        <div className="card fade">
          <div className="section-title">توزيع الأصوات</div>
          {vote.tally.map((t) => (
            <div className="player-row" key={t.id}>
              <span className="pname">{t.name}</span>
              <span className="badge">{t.count} صوت</span>
            </div>
          ))}
        </div>
      )}

      {isHost ? (
        <button className="btn" disabled={busy} onClick={next}>
          {busy ? '…' : 'الجولة التالية 🌙'}
        </button>
      ) : (
        <p className="muted center">سيبدأ المضيف الجولة التالية.</p>
      )}
    </>
  )
}

// تخمين لون الفريق من الدور للعرض فقط
function roleTeamOf(role: string): string {
  if (role === 'mo_menna' || role === 'misleader') return 'mo_menna'
  if (role === 'neutral') return 'neutral'
  return 'menna'
}
