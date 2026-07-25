import { useState } from 'react'
import { Overlay } from '../components/Overlay'
import { isNarratorEnabled, setNarratorEnabled, narrate } from '../lib/voice'

const NAME_KEY = 'mo_menna_name'

export function Settings({ onClose, onHelp }: { onClose: () => void; onHelp: () => void }) {
  const [narrator, setNarrator] = useState(isNarratorEnabled())
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const voiceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

  const toggleNarrator = () => {
    const next = !narrator
    setNarrator(next)
    setNarratorEnabled(next)
    if (next) narrate('تم تفعيل الراوي الصوتي.')
  }

  const clearName = () => {
    localStorage.removeItem(NAME_KEY)
    setName('')
  }

  return (
    <Overlay title="الإعدادات" onClose={onClose}>
      <div className="panel">
        <div className="section-title">الراوي الصوتي</div>
        <div className="toggle">
          <div>
            <div style={{ fontWeight: 700 }}>تشغيل الراوي</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {voiceSupported ? 'يقرأ أحداث الليل والنهار والنتائج بصوت عربي.' : 'المتصفح الحالي لا يدعم النطق الصوتي.'}
            </div>
          </div>
          <div className={`switch ${narrator ? 'on' : ''}`} onClick={toggleNarrator} role="switch" aria-checked={narrator}>
            <div className="knob" />
          </div>
        </div>
        {narrator && voiceSupported && (
          <button className="btn secondary small" style={{ marginTop: 6 }} onClick={() => narrate('هذا صوت الراوي في لعبة مو مننا.')}>
            جرّب الصوت 🔊
          </button>
        )}
      </div>

      <div className="panel">
        <div className="section-title">اسمك المحفوظ</div>
        <div className="toggle">
          <div style={{ fontWeight: 700 }}>{name || 'لا يوجد اسم محفوظ'}</div>
          {name && (
            <button className="btn ghost small" onClick={clearName}>
              مسح
            </button>
          )}
        </div>
        <div className="muted" style={{ fontSize: 13 }}>يُستخدم لملء اسمك تلقائيًا عند الانضمام.</div>
      </div>

      <div className="panel">
        <div className="section-title">عن اللعبة</div>
        <p className="muted" style={{ marginTop: 0 }}>
          «مو مننا» لعبة استنتاج اجتماعية جماعية، والتطبيق يتولّى دور الراوي وتوزيع الأدوار وإدارة الجولات والتصويت.
        </p>
        <button className="btn secondary" onClick={onHelp}>
          كيف تلعب؟ 📖
        </button>
      </div>

      <button className="btn" onClick={onClose}>تم</button>
    </Overlay>
  )
}
