import { Link, Outlet } from 'react-router'
import { useAuth } from '../auth/authContext'

export function AppShell() {
  const { user, isLoading, isLoggingOut, logoutError, logout } = useAuth()

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex shrink-0 items-center gap-2 rounded text-sm font-semibold tracking-tight text-slate-900 hover:text-accent"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5 shrink-0"
              viewBox="0 0 32 32"
              fill="none"
            >
              <rect width="32" height="32" rx="6" fill="#0f766e" />
              <rect x="7" y="8" width="18" height="3" rx="1.5" fill="#f8fafc" />
              <rect x="7" y="14.5" width="10" height="3" rx="1.5" fill="#f8fafc" />
              <rect x="20" y="14.5" width="5" height="3" rx="1.5" fill="#99f6e4" />
              <rect x="7" y="21" width="14" height="3" rx="1.5" fill="#f8fafc" />
            </svg>
            FlakeLedger
          </Link>

          <nav
            aria-label="Account"
            className="flex items-center gap-3 text-sm"
          >
            {isLoading ? null : user ? (
              <>
                <Link
                  to="/projects"
                  className="rounded px-1.5 py-1 font-medium text-slate-700 hover:text-accent"
                >
                  Projects
                </Link>
                <span className="hidden max-w-48 truncate text-slate-600 sm:inline">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void logout()
                  }}
                  disabled={isLoggingOut}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoggingOut ? 'Logging out...' : 'Log out'}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded px-1.5 py-1 font-medium text-slate-700 hover:text-accent"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
        {logoutError ? (
          <div className="border-t border-red-200 bg-red-50">
            <p
              role="alert"
              className="mx-auto max-w-3xl px-4 py-1.5 text-xs text-red-900 sm:px-6"
            >
              {logoutError}
            </p>
          </div>
        ) : null}
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  )
}
