import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, requireSupabase, supabase, supabaseConfigurationError } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [profileLoading, setProfileLoading] = useState(false)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true
    let profileRequest = 0
    let authEventVersion = 0
    const loadProfile = async (user, requestId) => {
      try {
        const { data, error } = await supabase.from('profiles')
          .select('id,display_name,role,account_status')
          .eq('id', user.id)
          .single()
        if (error) throw error
        if (active && requestId === profileRequest) {
          setProfile({
            ...data,
            display_name: data.display_name || user.user_metadata?.display_name || '',
            email: user.email || '',
          })
          setAuthError('')
        }
      } catch (error) {
        if (active && requestId === profileRequest) {
          setProfile(null)
          setAuthError(error.message || 'Unable to load your account profile.')
        }
      } finally {
        if (active && requestId === profileRequest) setProfileLoading(false)
      }
    }

    const applySession = (nextSession) => {
      if (!active) return
      profileRequest += 1
      const requestId = profileRequest
      setSession(nextSession)
      setProfile(null)
      setAuthError('')
      setLoading(false)
      if (!nextSession?.user) {
        setProfileLoading(false)
        return
      }
      setProfileLoading(true)
      void Promise.resolve().then(() => loadProfile(nextSession.user, requestId))
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventVersion += 1
      applySession(nextSession)
    })

    const initialAuthEventVersion = authEventVersion
    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authEventVersion !== initialAuthEventVersion) return
        if (error) throw error
        applySession(data.session)
      })
      .catch((error) => {
        if (!active || authEventVersion !== initialAuthEventVersion) return
        setAuthError(error.message || 'Unable to restore your session.')
        setLoading(false)
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signUp = useCallback(async ({ fullName, email, password }) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { display_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/student/dashboard`,
      },
    })
    if (error) throw error
    return data
  }, [])

  const signIn = useCallback(async ({ email, password }) => {
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) throw error
    return data
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
  }, [])

  const resetPassword = useCallback(async (email) => {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
  }, [])

  const updatePassword = useCallback(async (password) => {
    const { error } = await requireSupabase().auth.updateUser({ password })
    if (error) throw error
  }, [])

  const value = useMemo(() => ({
    user: session?.user ?? null,
    profile,
    session,
    loading,
    profileLoading,
    authError,
    isConfigured: isSupabaseConfigured,
    configurationError: supabaseConfigurationError,
    isDataConfigured: isSupabaseConfigured,
    signUp,
    signIn,
    signOut,
    resetPassword,
    updatePassword,
  }), [session, profile, loading, profileLoading, authError, signUp, signIn, signOut, resetPassword, updatePassword])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
