import { getDeviceId } from './device'

// عميل الخلفية — يكلّم دالة Vercel serverless على المسار /api/game.
// لا يحتاج المتصفح أي إعداد Firebase؛ كل شيء يمرّ عبر الخادم الآمن.
// Backend client — talks to the Vercel serverless function at /api/game.

// القاعدة قابلة للضبط لتسهيل الاختبار المحلي؛ الافتراضي نفس الأصل.
const API_BASE = (import.meta.env.VITE_API_BASE ?? '') as string

// التطبيق يعمل دائمًا (لا حاجة لإعداد على جهة العميل).
export const isConfigured = true

export async function callGame<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${API_BASE}/api/game`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, device: getDeviceId(), ...payload }),
  })
  let data: any = null
  try {
    data = await res.json()
  } catch {
    /* لا جسم */
  }
  if (!res.ok || (data && data.error)) {
    throw new Error(data?.error ?? `فشل الطلب (${res.status})`)
  }
  return data as T
}
