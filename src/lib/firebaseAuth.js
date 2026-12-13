import { getAuth } from '@firebase/auth'
import { firebaseApp, firebaseConfigurationError } from './firebase'

export const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null
export const isFirebaseAuthConfigured = Boolean(firebaseAuth)
export const firebaseAuthConfigurationError = firebaseConfigurationError

export function requireFirebaseAuth() {
  if (!firebaseAuth) throw new Error(firebaseAuthConfigurationError)
  return firebaseAuth
}
