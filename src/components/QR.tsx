import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

// يرسم رمز QR كصورة data URL لمشاركة رابط الانضمام للغرفة.
export function QR({ value }: { value: string }) {
  const [src, setSrc] = useState<string>('')
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: 400, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(''))
  }, [value])
  if (!src) return null
  return (
    <div className="qr">
      <img src={src} alt="رمز الانضمام" />
    </div>
  )
}
