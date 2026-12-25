import { Link, Outlet } from 'react-router'

export function AppShell() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded text-sm font-semibold tracking-tight text-slate-900 hover:text-accent"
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
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  )
}
