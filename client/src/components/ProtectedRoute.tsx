import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'

export function ProtectedRoute() {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <p role="status" className="text-sm text-slate-600">
        Checking session...
      </p>
    )
  }

  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to="/login" replace state={{ from }} />
  }

  return <Outlet />
}
