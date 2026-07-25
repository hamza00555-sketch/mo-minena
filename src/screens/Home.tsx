import { useState } from 'react'
import { api } from '../lib/api'
import type { GameSettings } from '../game/types'
import { logoArt } from '../assets/roleArt'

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
  const [mode, setMode] = useState<'menu' | 'create' | 'join'>(initialJoin ? 'join' : 'menu')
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

  return (
    <>
      <div className="brand fade">
        <img className="brand-emblem" src={logoArt} alt="مو مننا" />
        <div className="logo">مو مننا</div>
        <div className="tag">من منكم يعمل ضدّ المجموعة؟</div>
      </div>

      {error && <div className="error">{error}</div>}

      {mode === 'menu' && (
        <div className="card fade">
          <div className="field">
            <label>اسمك</label>
            <input
              type="text"
              value={name}
              maxLength={16}
              placeholder="مثال: أحمد"
              onChange={(e) => rememberName(e.target.value)}
            />
          </div>
          <div className="btn-row">
            <button className="btn" onClick={() => setMode('create')}>
              إنشاء غرفة
            </button>
            <button className="btn secondary" onClick={() => setMode('join')}>
              انضمام بغرفة
            </button>
          </div>
        </div>
      )}

      {mode === 'create' && (
        <div className="card fade">
          <div className="section-title">إنشاء غرفة جديدة</div>
          <p className="muted">ستكون المضيف: يمكنك ضبط الإعدادات ثم بدء اللعبة بعد انضمام الجميع.</p>
          <div className="field">
            <label>اسمك</label>
            <input type="text" value={name} maxLength={16} onChange={(e) => rememberName(e.target.value)} />
          </div>
          <button className="btn" disabled={busy} onClick={create}>
            {busy ? 'جارٍ الإنشاء…' : 'أنشئ الغرفة'}
          </button>
          <button className="link center" style={{ display: 'block', margin: '12px auto 0' }} onClick={() => setMode('menu')}>
            رجوع
          </button>
        </div>
      )}

      {mode === 'join' && (
        <div className="card fade">
          <div className="section-title">الانضمام لغرفة</div>
          <div className="field">
            <label>اسمك</label>
            <input type="text" value={name} maxLength={16} onChange={(e) => rememberName(e.target.value)} />
          </div>
          <div className="field">
            <label>رمز الغرفة</label>
            <input
              type="text"
              className="code-input"
              value={code}
              maxLength={5}
              placeholder="ABCDE"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <button className="btn" disabled={busy} onClick={join}>
            {busy ? 'جارٍ الانضمام…' : 'انضم'}
          </button>
          <button className="link center" style={{ display: 'block', margin: '12px auto 0' }} onClick={() => setMode('menu')}>
            رجوع
          </button>
        </div>
      )}

      <div className="spacer" />
      <p className="muted center">
        لعبة اجتماعية جماعية تُلعب حول الطاولة — التطبيق يتولّى دور الراوي وتوزيع الأدوار والتصويت.
      </p>
    </>
  )
}
