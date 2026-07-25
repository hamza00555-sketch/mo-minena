import { useState } from 'react'
import type { PhaseProps } from '../GameRoom'
import { QR } from '../../components/QR'
import { THEMES, getTheme } from '../../game/themes'
import { ROLES, SELECTABLE_SPECIAL_ROLES } from '../../game/roles'
import { validateSettings } from '../../game/engine'
import { api } from '../../lib/api'
import { ROLE_ART } from '../../assets/roleArt'
import type { GameSettings, RoleId } from '../../game/types'

export function Lobby({ sync }: PhaseProps) {
  const { room, players, me } = sync
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [local, setLocal] = useState<GameSettings>(room!.settings)
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState<'players' | 'settings'>('players')

  if (!room) return null
  const isHost = me?.is_host ?? false
  const theme = getTheme(room.theme)
  const joinUrl = `${location.origin}${location.pathname}?join=${room.code}`

  const patch = async (next: Partial<GameSettings>, nextTheme?: string) => {
    const merged = { ...local, ...next }
    setLocal(merged)
    try {
      await api.updateSettings(room.id, merged, nextTheme ?? room.theme)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const start = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api.startGame(room.id)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* تجاهل */
    }
  }

  const validationError = validateSettings(players.length, local)

  const playersPanel = (
    <div className="panel fade">
      <div className="section-title">اللاعبون · {players.length}</div>
      <div className="stagger">
        {players.map((p) => (
          <div className="player-row" key={p.id}>
            <div className="avatar">{p.name.charAt(0)}</div>
            <span className="pname">{p.name}</span>
            {p.is_host && <span className="badge host">مضيف</span>}
            {p.id === me?.player_id && <span className="badge">أنت</span>}
          </div>
        ))}
      </div>
      {players.length < 4 && (
        <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>
          يلزم 4 لاعبين على الأقل لبدء اللعبة — بانتظار الانضمام…
        </p>
      )}
    </div>
  )

  const settingsPanel = (
    <div className="panel fade">
      <div className="section-title">إعدادات الجلسة</div>

      <div className="field">
        <label>عدد فريق «مو مننا»</label>
        <div className="btn-row">
          <button className="btn secondary small" onClick={() => patch({ moMennaCount: Math.max(1, local.moMennaCount - 1) })}>
            −
          </button>
          <span className="stat" style={{ flex: 1, justifyContent: 'center', fontSize: 17 }}>
            {local.moMennaCount}
          </span>
          <button className="btn secondary small" onClick={() => patch({ moMennaCount: local.moMennaCount + 1 })}>
            +
          </button>
        </div>
      </div>

      <div className="field">
        <label>الأدوار الخاصة</label>
        <div className="chips">
          {SELECTABLE_SPECIAL_ROLES.map((r) => {
            const active = local.specialRoles.includes(r)
            return (
              <span
                key={r}
                className={`chip ${active ? 'active' : ''}`}
                onClick={() =>
                  patch({
                    specialRoles: active
                      ? local.specialRoles.filter((x) => x !== r)
                      : [...local.specialRoles, r],
                  })
                }
              >
                <img className="chip-ic" src={ROLE_ART[r as RoleId]} alt="" />
                {theme.roleNames[r as RoleId]}
              </span>
            )
          })}
        </div>
      </div>

      <div className="field">
        <label>الثيم</label>
        <div className="chips">
          {THEMES.map((t) => (
            <span key={t.id} className={`chip ${room.theme === t.id ? 'active' : ''}`} onClick={() => patch({}, t.id)}>
              {t.emoji} {t.name}
            </span>
          ))}
        </div>
      </div>

      <div className="field">
        <label>مدة النقاش</label>
        <select value={local.discussionSeconds} onChange={(e) => patch({ discussionSeconds: Number(e.target.value) })}>
          <option value={60}>دقيقة</option>
          <option value={120}>دقيقتان</option>
          <option value={180}>٣ دقائق</option>
          <option value={300}>٥ دقائق</option>
        </select>
      </div>

      <div className="field">
        <label>مدة التصويت</label>
        <select value={local.voteSeconds} onChange={(e) => patch({ voteSeconds: Number(e.target.value) })}>
          <option value={30}>٣٠ ثانية</option>
          <option value={45}>٤٥ ثانية</option>
          <option value={60}>دقيقة</option>
          <option value={90}>دقيقة ونصف</option>
        </select>
      </div>

      <div className="field">
        <label>عند تعادل الأصوات</label>
        <div className="chips">
          <span className={`chip ${local.tieRule === 'no_elimination' ? 'active' : ''}`} onClick={() => patch({ tieRule: 'no_elimination' })}>
            لا يخرج أحد
          </span>
          <span className={`chip ${local.tieRule === 'random' ? 'active' : ''}`} onClick={() => patch({ tieRule: 'random' })}>
            اختيار عشوائي
          </span>
        </div>
      </div>

      <div className="toggle">
        <span>كشف دور اللاعب الخارج</span>
        <div
          className={`switch ${local.revealRoleOnElimination ? 'on' : ''}`}
          onClick={() => patch({ revealRoleOnElimination: !local.revealRoleOnElimination })}
        >
          <div className="knob" />
        </div>
      </div>
    </div>
  )

  return (
    <>
      <div className="card room-code fade">
        <div className="section-title">رمز الغرفة</div>
        <div className="big" onClick={copyCode} style={{ cursor: 'pointer' }}>
          {room.code}
        </div>
        <button className="link" onClick={copyCode}>
          {copied ? 'تم النسخ ✓' : 'انسخ الرمز'}
        </button>
        <QR value={joinUrl} />
        <p className="muted" style={{ marginBottom: 0 }}>شارك الرمز أو امسح رمز QR للانضمام.</p>
      </div>

      {err && <div className="error">{err}</div>}

      {isHost ? (
        <>
          <div className="seg">
            <button className={tab === 'players' ? 'active' : ''} onClick={() => setTab('players')}>
              اللاعبون · {players.length}
            </button>
            <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
              الإعدادات
            </button>
          </div>

          {tab === 'players' ? playersPanel : settingsPanel}

          {validationError && <div className="error">{validationError}</div>}
          <button className="btn" disabled={busy || !!validationError} onClick={start}>
            {busy ? 'جارٍ توزيع الأدوار…' : 'ابدأ اللعبة 🎭'}
          </button>
          <p className="muted center" style={{ marginBottom: 0 }}>
            التوزيع: {local.moMennaCount} {theme.teamNames.mo_menna}
            {local.specialRoles.length > 0 &&
              '، ' + local.specialRoles.map((r) => ROLES[r] && theme.roleNames[r]).filter(Boolean).join('، ')}
            ، والبقية {theme.teamNames.menna}.
          </p>
        </>
      ) : (
        <>
          {playersPanel}
          <div className="panel center fade">
            <p className="muted" style={{ marginBottom: 0 }}>في انتظار أن يبدأ المضيف اللعبة…</p>
          </div>
        </>
      )}
    </>
  )
}
