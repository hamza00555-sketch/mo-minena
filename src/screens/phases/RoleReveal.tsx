import { useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { api } from '../../lib/api'
import type { RoleId } from '../../game/types'
import { ROLE_ART } from '../../assets/roleArt'

export const ROLE_EMOJI: Record<RoleId, string> = {
  citizen: '🧑',
  mo_menna: '🗡️',
  detective: '🔍',
  protector: '🛡️',
  watcher: '👁️',
  misleader: '🎭',
  neutral: '🃏',
}

export function RoleReveal({ sync }: PhaseProps) {
  const { room, me } = sync
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!room || !me) return null
  const theme = getTheme(room.theme)
  const isHost = me.is_host

  const startNight = async () => {
    setBusy(true)
    try {
      await api.beginNight(room.id)
    } finally {
      setBusy(false)
    }
  }

  if (!me.role) {
    return (
      <div className="card center fade">
        <p className="muted">جارٍ توزيع الأدوار…</p>
      </div>
    )
  }

  const teamClass = `team-${me.team}`
  const teamName =
    me.team === 'mo_menna' ? theme.teamNames.mo_menna : me.team === 'neutral' ? theme.teamNames.neutral : theme.teamNames.menna

  return (
    <>
      {!shown ? (
        <div className="card reveal-card fade" onClick={() => setShown(true)} style={{ cursor: 'pointer' }}>
          <div className="reveal-emoji">🤫</div>
          <h2>دورك جاهز</h2>
          <p className="muted">تأكّد أن لا أحد يرى شاشتك، ثم اضغط لكشف دورك.</p>
          <button className="btn" style={{ marginTop: 14 }}>
            اكشف دوري
          </button>
        </div>
      ) : (
        <div className="card reveal-card fade">
          <img className="role-art" src={ROLE_ART[me.role]} alt={theme.roleNames[me.role]} />
          <div className="reveal-role">{theme.roleNames[me.role]}</div>
          <div className={`reveal-team ${teamClass}`}>{teamName}</div>
          <p>{theme.roleDescriptions[me.role]}</p>

          {me.team === 'mo_menna' && me.allies.length > 0 && (
            <div className="announce" style={{ textAlign: 'right' }}>
              <strong>رفاقك في الفريق:</strong>
              <div className="chips" style={{ marginTop: 8 }}>
                {me.allies.map((a) => (
                  <span key={a.id} className="chip active">
                    {a.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <button className="btn secondary" style={{ marginTop: 14 }} onClick={() => setShown(false)}>
            إخفاء
          </button>
        </div>
      )}

      {isHost ? (
        <>
          <p className="muted center">تأكّد أن كل لاعب شاهد دوره على جهازه، ثم ابدأ الليل.</p>
          <button className="btn" disabled={busy} onClick={startNight}>
            {busy ? '…' : 'ابدأ الليل 🌙'}
          </button>
        </>
      ) : (
        <p className="muted center">عندما يشاهد الجميع أدوارهم، سيبدأ المضيف الليل.</p>
      )}
    </>
  )
}
