import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { fetchCurrentUser, logoutRequest, type User } from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'
import { AUTH_QUERY_KEY, AuthContext } from './authContext'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const { data: user = null, isLoading } = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: ({ signal }) => fetchCurrentUser(signal),
    retry: false,
    staleTime: 60_000,
  })

  const setSessionUser = useCallback(
    (nextUser: User) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, nextUser)
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    setIsLoggingOut(true)
    try {
      await logoutRequest()
    } finally {
      // Clear cached data even if the server session had already expired.
      queryClient.clear()
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
      setIsLoggingOut(false)
      navigate('/login', { replace: true })
    }
  }, [navigate, queryClient])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.clear()
      queryClient.setQueryData(AUTH_QUERY_KEY, null)
      if (location.pathname !== '/login' && location.pathname !== '/register') {
        const from = `${location.pathname}${location.search}${location.hash}`
        navigate('/login', { replace: true, state: { from } })
      }
    })
    return () => {
      setUnauthorizedHandler(null)
    }
  }, [location.hash, location.pathname, location.search, navigate, queryClient])

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isLoggingOut, setSessionUser, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}
