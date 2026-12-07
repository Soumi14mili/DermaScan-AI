import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, extractApiError, getStoredToken, setStoredToken } from '@/services/api'
import type { ModelStatus, UserProfile } from '@/lib/types'

interface AuthContextValue {
  user: UserProfile | null
  loading: boolean
  modelStatus: ModelStatus | null
  refreshMe: () => Promise<void>
  refreshModelStatus: () => Promise<void>
  login: (email: string, password: string) => Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }>
  register: (payload: {
    name: string
    email: string
    password: string
    age?: number
    ageRange?: string
    skinType: string
    sensitivity?: string
    allergies?: string[]
    budget?: string
    goals: string[]
  }) => Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }>
  logout: () => Promise<void>
  updateProfile: (patch: Partial<UserProfile>) => Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState<boolean>(Boolean(getStoredToken()))
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null)

  const refreshModelStatus = useCallback(async () => {
    try {
      const { data } = await api.get<ModelStatus>('/model/status')
      setModelStatus(data)
    } catch {
      setModelStatus(null)
    }
  }, [])

  const refreshMe = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const { data } = await api.get<UserProfile>('/auth/me')
      setUser(data)
    } catch {
      setStoredToken(null)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshModelStatus()
    refreshMe()
  }, [refreshModelStatus, refreshMe])

  const login = useCallback(async (email: string, password: string) => {
    try {
      const { data } = await api.post<{ access_token: string; user: UserProfile }>('/auth/login', {
        email,
        password,
      })
      setStoredToken(data.access_token)
      setUser(data.user)
      return { ok: true as const, user: data.user }
    } catch (err) {
      return { ok: false as const, error: extractApiError(err, 'Unable to sign in.') }
    }
  }, [])

  const register = useCallback(
    async (payload: {
      name: string
      email: string
      password: string
      age?: number
      ageRange?: string
      skinType: string
      sensitivity?: string
      allergies?: string[]
      budget?: string
      goals: string[]
    }) => {
      try {
        const { data } = await api.post<{ access_token: string; user: UserProfile }>('/auth/register', payload)
        setStoredToken(data.access_token)
        setUser(data.user)
        return { ok: true as const, user: data.user }
      } catch (err) {
        return { ok: false as const, error: extractApiError(err, 'Registration failed.') }
      }
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await api.post('/auth/logout')
      }
    } catch {
      // ignore network/session errors during logout
    } finally {
      setStoredToken(null)
      setUser(null)
    }
  }, [])

  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    try {
      const { data } = await api.put<UserProfile>('/auth/profile', patch)
      setUser(data)
      return { ok: true as const, user: data }
    } catch (err) {
      return { ok: false as const, error: extractApiError(err, 'Could not update profile.') }
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        modelStatus,
        refreshMe,
        refreshModelStatus,
        login,
        register,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
