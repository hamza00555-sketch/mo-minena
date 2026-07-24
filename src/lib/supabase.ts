import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// عميل Supabase — يُقرأ من متغيّرات البيئة (.env)
// Supabase client, read from Vite env vars.

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && anon)

export const supabase: SupabaseClient = createClient(
  url ?? 'https://placeholder.supabase.co',
  anon ?? 'placeholder-anon-key',
  { realtime: { params: { eventsPerSecond: 5 } } },
)

/** استدعاء دالة اللعبة الموثوقة (Edge Function) */
export async function callGame<T = any>(action: string, payload: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('game', {
    body: { action, ...payload },
  })
  if (error) {
    // حاول استخراج رسالة الخطأ من الجسم
    let msg = error.message
    try {
      const ctx = (error as any).context
      if (ctx && typeof ctx.json === 'function') {
        const body = await ctx.json()
        if (body?.error) msg = body.error
      }
    } catch {
      /* تجاهل */
    }
    throw new Error(msg)
  }
  if (data && (data as any).error) throw new Error((data as any).error)
  return data as T
}
