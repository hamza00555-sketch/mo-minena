import { useEffect, useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { getTheme } from '../../game/themes'
import { ROLE_ART } from '../../assets/roleArt'
import { api } from '../../lib/api'
import { narrate } from '../../lib/voice'
import type { RoleId, Team } from '../../game/types'

export function GameOver({ sync, onLeave }: PhaseProps) {
  const { room } = sync
  const [roster, setRoster] = useState<
    { name: string; role: RoleId; team: Team; alive: boolean }[]
  >([])
  const theme = room ? getTheme(room.theme) : null

  useEffect(() => {
    if (!room) return
    api.getSummary(room.id).then((s) => setRoster(s.roster)).catch(() => {})
  }, [room?.id])

  useEffect(() => {
    if (!room || !theme) return
    const winnerName = winnerLabel(room.winner, theme)
    narrate(`انتهت اللعبة! الفائز: ${winnerName}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.winner])

  if (!room || !theme) return null
  const winnerName = winnerLabel(room.winner, theme)
  const winnerClass = room.winner === 'mo_menna' ? 'team-mo_menna' : room.winner === 'neutral' ? 'team-neutral' : 'team-menna'

  return (
    <>
      <div className="card reveal-card fade">
        <div className="reveal-emoji">🏆</div>
        <h2>انتهت اللعبة</h2>
        <div className={`reveal-team ${winnerClass}`} style={{ fontSize: 18, marginTop: 10 }}>
          فاز فريق {winnerName}
        </div>
      </div>

      {roster.length > 0 && (
        <div className="card fade">
          <div className="section-title">كشف الأدوار</div>
          {roster.map((r, i) => (
            <div className={`player-row ${r.alive ? '' : 'dead'}`} key={i}>
              <div className="avatar img">
                <img src={ROLE_ART[r.role]} alt="" />
              </div>
              <span className="pname">{r.name}</span>
              <span className={`badge team-${r.team}`}>{theme.roleNames[r.role]}</span>
            </div>
          ))}
        </div>
      )}

      <button className="btn" onClick={onLeave}>
        العودة للرئيسية
      </button>
    </>
  )
}

function winnerLabel(winner: Team | null, theme: ReturnType<typeof getTheme>): string {
  if (winner === 'mo_menna') return theme.teamNames.mo_menna
  if (winner === 'neutral') return theme.teamNames.neutral
  return theme.teamNames.menna
}
