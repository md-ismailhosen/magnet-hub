import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
export const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY
  || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)?.trim()

function getJwtPayload(key) {
  const encodedPayload = key.split('.')[1]
  if (!encodedPayload || typeof globalThis.atob !== 'function') return null

  try {
    const base64Payload = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const payload = globalThis.atob(base64Payload.padEnd(Math.ceil(base64Payload.length / 4) * 4, '='))
    return JSON.parse(payload)
  } catch {
    return null
  }
}

function getConfigurationError() {
  const missingVariables = [
    !supabaseUrl && 'VITE_SUPABASE_URL',
    !supabaseAnonKey && 'VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY',
  ].filter(Boolean)

  if (missingVariables.length) {
    return `Set ${missingVariables.join(' and ')} in .env.local (copy .env.example), then restart the Vite dev server.`
  }

  let parsedUrl
  try {
    parsedUrl = new URL(supabaseUrl)
  } catch {
    return 'VITE_SUPABASE_URL must be a valid Supabase project URL.'
  }

  const isLocalDevelopmentHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)
  if (parsedUrl.protocol !== 'https:' && !(parsedUrl.protocol === 'http:' && isLocalDevelopmentHost)) {
    return 'VITE_SUPABASE_URL must use HTTPS. HTTP is allowed only for a local Supabase development server.'
  }
  if (parsedUrl.username || parsedUrl.password || parsedUrl.pathname !== '/' || parsedUrl.search || parsedUrl.hash) {
    return 'VITE_SUPABASE_URL must be the project base URL, without credentials, a path, query, or fragment.'
  }

  const isPublishableKey = supabaseAnonKey.startsWith('sb_publishable_')
  const isLegacyAnonKey = getJwtPayload(supabaseAnonKey)?.role === 'anon'
  if (!isPublishableKey && !isLegacyAnonKey) {
    return 'VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY must contain the public anon or sb_publishable_ key. Never use a service-role or sb_secret_ key in frontend code.'
  }

  return ''
}

export const supabaseConfigurationError = getConfigurationError()
export const isSupabaseConfigured = !supabaseConfigurationError
export const supabase = isSupabaseConfigured ? createClient(supabaseUrl, supabaseAnonKey) : null

export function requireSupabase() {
  if (!supabase) throw new Error(supabaseConfigurationError)
  return supabase
}
