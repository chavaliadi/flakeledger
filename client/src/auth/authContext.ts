import { createContext, useContext } from 'react'
import type { User } from '../api/auth'

export const AUTH_QUERY_KEY = ['auth', 'me'] as const

export interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isLoggingOut: boolean
  logoutError: string | null
  setSessionUser: (user: User) => void
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return value
}
