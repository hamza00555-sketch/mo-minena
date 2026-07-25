import { useEffect, type ReactNode } from 'react'

// طبقة عرض (sheet) قابلة لإعادة الاستخدام للشاشات المنبثقة: خلفية معتمة + لوح
// قابل للتمرير برأس ثابت وزر إغلاق. يدعم مفتاح Escape وقفل تمرير الخلفية.
export function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="sheet-x" onClick={onClose} aria-label="إغلاق">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}
