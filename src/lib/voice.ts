// الراوي الصوتي — يستخدم Web Speech API لنطق النصوص العربية عند توفّره.
// Voice narrator using the browser Web Speech API (Arabic when available).

const KEY = 'mo_menna_narrator'
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
})()

export function setNarratorEnabled(v: boolean) {
  enabled = v
  try {
    localStorage.setItem(KEY, v ? 'on' : 'off')
  } catch {
    /* تجاهل */
  }
  if (!v && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

export function isNarratorEnabled() {
  return enabled
}

function pickArabicVoice(): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null
  const voices = window.speechSynthesis.getVoices()
  return voices.find((v) => v.lang?.toLowerCase().startsWith('ar')) ?? null
}

export function narrate(text: string) {
  if (!enabled || !text) return
  if (!('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ar-SA'
    const v = pickArabicVoice()
    if (v) u.voice = v
    u.rate = 0.95
    u.pitch = 1
    window.speechSynthesis.speak(u)
  } catch {
    /* تجاهل */
  }
}

export function stopNarration() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}
