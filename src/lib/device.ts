// رمز سرّي دائم لكل جهاز، يُستخدم لإثبات هوية اللاعب دون كشف دوره للآخرين.
// A persistent secret token per device — used to authenticate the player
// to the Edge Function without exposing their role to anyone else.

const KEY = 'mo_menna_device_id'

function randomToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function getDeviceId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = randomToken()
    localStorage.setItem(KEY, id)
  }
  return id
}
