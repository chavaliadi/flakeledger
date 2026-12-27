import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { ErrorState } from './QueryStates'

export function ProtectedRoute() {
  const { user, isLoading, sessionError, retrySession } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <p role="status" className="text-sm text-slate-600">
        Checking session...
      </p>
    )
  }

  if (sessionError) {
    return (
      <ErrorState
        message={sessionError}
        onRetry={() => {
          void retrySession()
        }}
      />
    )
  }

  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to="/login" replace state={{ from }} />
  }

  return <Outlet />
}
