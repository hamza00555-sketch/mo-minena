import { useState } from 'react'
import { api } from '../lib/api'
import type { GameSettings } from '../game/types'
import { mastheadArt } from '../assets/roleArt'
import { HowToPlay } from './HowToPlay'
import { Settings } from './Settings'

const NAME_KEY = 'mo_menna_name'

const defaultSettings: GameSettings = {
  moMennaCount: 2,
  specialRoles: ['detective', 'protector'],
  discussionSeconds: 180,
  voteSeconds: 45,
  revealRoleOnElimination: true,
  tieRule: 'no_elimination',
  theme: 'classic',
}

function joinParam(): string {
  try {
    return (new URLSearchParams(location.search).get('join') ?? '').toUpperCase()
  } catch {
    return ''
  }
}

export function Home({ onEnter }: { onEnter: (roomId: string) => void }) {
  const initialJoin = joinParam()
  const [tab, setTab] = useState<'create' | 'join'>(initialJoin ? 'join' : 'create')
  const [overlay, setOverlay] = useState<'help' | 'settings' | null>(null)
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [code, setCode] = useState(initialJoin)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const rememberName = (n: string) => {
    setName(n)
    localStorage.setItem(NAME_KEY, n.trim())
  }

  const create = async () => {
    if (!name.trim()) return setError('اكتب اسمك أولًا.')
    setBusy(true)
    setError(null)
    try {
      const res = await api.createRoom(name.trim(), defaultSettings, 'classic')
      onEnter(res.room_id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const join = async () => {
    if (!name.trim()) return setError('اكتب اسمك أولًا.')
    if (code.trim().length < 4) return setError('أدخل رمز الغرفة.')
    setBusy(true)
    setError(null)
    try {
      const res = await api.joinRoom(code.trim().toUpperCase(), name.trim())
      onEnter(res.room_id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = tab === 'create' ? create : join

  return (
    <>
      <div className="masthead fade">
        <img src={mastheadArt} alt="" />
        <div className="mh-inner">
          <div className="logo">مو مننا</div>
          <div className="tag">من منكم يعمل ضدّ المجموعة؟</div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="panel fade">
        <div className="seg" style={{ marginBottom: 16 }}>
          <button className={tab === 'create' ? 'active' : ''} onClick={() => setTab('create')}>
            إنشاء غرفة
          </button>
          <button className={tab === 'join' ? 'active' : ''} onClick={() => setTab('join')}>
            انضمام بغرفة
          </button>
        </div>

        <div className="field">
          <label>اسمك</label>
          <input
            type="text"
            value={name}
            maxLength={16}
            placeholder="مثال: أحمد"
            onChange={(e) => rememberName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && tab === 'create' && submit()}
          />
        </div>

        {tab === 'join' && (
          <div className="field fade">
            <label>رمز الغرفة</label>
            <input
              type="text"
              className="code-input"
              value={code}
              maxLength={5}
              placeholder="ABCDE"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
          </div>
        )}

        <button className="btn" disabled={busy} onClick={submit}>
          {busy ? '…' : tab === 'create' ? 'أنشئ الغرفة' : 'انضمّ للغرفة'}
        </button>
        <p className="muted center" style={{ marginTop: 10, marginBottom: 0 }}>
          {tab === 'create'
            ? 'ستكون المضيف وتتحكّم بالإعدادات وبدء الجولة.'
            : 'اطلب رمز الغرفة من المضيف أو امسح رمز QR.'}
        </p>
      </div>

      <div className="btn-row" style={{ marginTop: 2 }}>
        <button className="btn ghost" onClick={() => setOverlay('help')}>
          كيف تلعب؟ 📖
        </button>
        <button className="btn ghost" onClick={() => setOverlay('settings')}>
          الإعدادات ⚙️
        </button>
      </div>

      <div className="spacer" />
      <p className="muted center" style={{ marginBottom: 0 }}>
        لعبة استنتاج اجتماعية تُلعب حول الطاولة — التطبيق يتولّى الراوي وتوزيع الأدوار والتصويت.
      </p>

      {overlay === 'help' && <HowToPlay onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && (
        <Settings onClose={() => setOverlay(null)} onHelp={() => setOverlay('help')} />
      )}
    </>
  )
}
