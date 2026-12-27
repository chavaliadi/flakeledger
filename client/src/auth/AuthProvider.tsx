import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { fetchCurrentUser, logoutRequest, type User } from '../api/auth'
import { setUnauthorizedHandler } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { AuthContext } from './authContext'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  const {
    data: user = null,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: queryKeys.auth.me,
    queryFn: ({ signal }) => fetchCurrentUser(signal),
    retry: false,
    staleTime: 60_000,
  })

  const sessionError = isError
    ? 'Could not verify your session. Please try again.'
    : null

  const retrySession = useCallback(async () => {
    await refetch()
  }, [refetch])

  const setSessionUser = useCallback(
    (nextUser: User) => {
      setLogoutError(null)
      queryClient.setQueryData(queryKeys.auth.me, nextUser)
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    setIsLoggingOut(true)
    setLogoutError(null)
    try {
      await logoutRequest()
      queryClient.clear()
      queryClient.setQueryData(queryKeys.auth.me, null)
      navigate('/login', { replace: true })
    } catch {
      setLogoutError('Could not log out. Please try again.')
    } finally {
      setIsLoggingOut(false)
    }
  }, [navigate, queryClient])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setLogoutError(null)
      queryClient.clear()
      queryClient.setQueryData(queryKeys.auth.me, null)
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
      value={{
        user,
        isLoading: isLoading || (isError && isFetching),
        sessionError,
        retrySession,
        isLoggingOut,
        logoutError,
        setSessionUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
