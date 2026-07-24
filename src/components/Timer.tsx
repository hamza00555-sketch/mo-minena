import { useEffect, useState } from 'react'

// مؤقّت تنازلي يعرض الوقت المتبقّي بصيغة دقائق:ثوانٍ.
export function Timer({
  seconds,
  onDone,
  running = true,
}: {
  seconds: number
  onDone?: () => void
  running?: boolean
}) {
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    setLeft(seconds)
  }, [seconds])

  useEffect(() => {
    if (!running) return
    if (left <= 0) {
      onDone?.()
      return
    }
    const t = setTimeout(() => setLeft((v) => v - 1), 1000)
    return () => clearTimeout(t)
  }, [left, running, onDone])

  const m = Math.floor(Math.max(0, left) / 60)
  const s = Math.max(0, left) % 60
  return (
    <div className={`timer ${left <= 10 ? 'low' : ''}`}>
      {m}:{s.toString().padStart(2, '0')}
    </div>
  )
}
