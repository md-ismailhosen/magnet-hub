import { getApps, initializeApp } from '@firebase/app'
import { initializeAnalytics, isSupported, logEvent } from '@firebase/analytics'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim(),
}

const hasFirebaseAppConfig = Boolean(
  firebaseConfig.apiKey
  && firebaseConfig.projectId
  && firebaseConfig.appId
)
const existingFirebaseApp = getApps().find(({ name }) => name === '[DEFAULT]')

export const firebaseConfigurationError = hasFirebaseAppConfig
  ? ''
  : 'Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID in .env.local, then restart Vite.'

export const firebaseApp = hasFirebaseAppConfig
  ? existingFirebaseApp || initializeApp(firebaseConfig)
  : null

let analyticsPromise

async function getFirebaseAnalytics() {
  if (!firebaseApp || !firebaseConfig.measurementId) return null

  if (!analyticsPromise) {
    analyticsPromise = isSupported().then((supported) => (
      supported ? initializeAnalytics(firebaseApp, { config: { send_page_view: false } }) : null
    ))
  }

  return analyticsPromise
}

export async function logFirebasePageView(path) {
  const analytics = await getFirebaseAnalytics()
  if (!analytics) return

  logEvent(analytics, 'page_view', {
    page_path: path,
    page_title: document.title,
    page_location: `${window.location.origin}${path}`,
  })
}


console.log("Firebase API Key exists:", Boolean(firebaseConfig.apiKey))
console.log("Firebase Project:", firebaseConfig.projectId)
console.log("Firebase App:", firebaseConfig.appId)
