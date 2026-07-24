import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, signInAnonymously, onAuthStateChanged, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'
import { getFunctions, httpsCallable, type Functions } from 'firebase/functions'

// إعداد Firebase — يُقرأ من متغيّرات البيئة (.env)
// Firebase config read from Vite env vars.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const isConfigured = Boolean(config.apiKey && config.projectId && config.appId)

let app: FirebaseApp | undefined
let _db: Firestore | undefined
let _auth: Auth | undefined
let _functions: Functions | undefined

if (isConfigured) {
  app = initializeApp(config)
  _db = getFirestore(app)
  _auth = getAuth(app)
  _functions = getFunctions(app)
}

export const db = _db as Firestore
export const auth = _auth as Auth
export const functions = _functions as Functions

// يضمن تسجيل دخول مجهول ويعيد معرّف المستخدم (هوية اللاعب غير القابلة للانتحال).
// Ensures anonymous sign-in and returns the uid — the unspoofable player identity.
let uidPromise: Promise<string> | null = null
export function ensureAuth(): Promise<string> {
  if (!isConfigured) return Promise.reject(new Error('Firebase غير مضبوط.'))
  if (auth.currentUser) return Promise.resolve(auth.currentUser.uid)
  if (uidPromise) return uidPromise
  uidPromise = new Promise<string>((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        unsub()
        resolve(user.uid)
      }
    })
    signInAnonymously(auth).catch((e) => {
      unsub()
      uidPromise = null
      reject(e)
    })
  })
  return uidPromise
}

/** استدعاء دالة اللعبة الموثوقة (Cloud Function) */
export async function callGame<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  await ensureAuth()
  const fn = httpsCallable(functions, 'game')
  try {
    const res = await fn({ action, ...payload })
    return res.data as T
  } catch (e: any) {
    // رسائل أخطاء Cloud Functions تأتي في e.message
    throw new Error(e?.message ?? 'تعذّر تنفيذ العملية.')
  }
}
