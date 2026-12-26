import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'
import { StatusBadge } from '../components/StatusBadge'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { FlakinessStatus } from '../types/flakiness'

interface StatusEntry {
  status: FlakinessStatus
  description: string
}

const STATUS_ENTRIES: readonly StatusEntry[] = [
  {
    status: 'confirmed',
    description:
      'Passed and failed on the same code in at least two commit + environment pairs.',
  },
  {
    status: 'suspected',
    description:
      'Passed and failed on the same code in one commit + environment pair so far.',
  },
  {
    status: 'consistent',
    description:
      'Always gave the same result whenever run more than once on the same commit and environment.',
  },
  {
    status: 'insufficient-data',
    description:
      'Has not run at least twice on any single commit and environment yet.',
  },
]

export function HomePage() {
  useDocumentTitle('')
  const { user, isLoading } = useAuth()

  return (
    <div className="space-y-6">
      <section aria-labelledby="about-heading" className="space-y-3">
        <h1
          id="about-heading"
          className="text-xl font-semibold tracking-tight text-slate-900"
        >
          Flaky test detection
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-700">
          A flaky test passes and fails on the same code. Upload JUnit reports
          from CI to spot unstable tests, review their history, and quarantine
          them so known flakes stop blocking merges.
        </p>
        {isLoading ? null : (
          <p className="pt-1">
            {user ? (
              <Link
                to="/projects"
                className="inline-flex rounded bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
              >
                Go to projects
              </Link>
            ) : (
              <Link
                to="/register"
                className="inline-flex rounded bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
              >
                Create an account
              </Link>
            )}
          </p>
        )}
      </section>

      <section aria-labelledby="statuses-heading" className="space-y-3">
        <h2
          id="statuses-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Flake statuses
        </h2>

        <dl className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {STATUS_ENTRIES.map(({ status, description }) => (
            <div
              key={status}
              className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <dt className="flex shrink-0 items-center sm:w-40">
                <StatusBadge status={status} />
              </dt>
              <dd className="min-w-0 flex-1 text-sm text-slate-700">
                {description}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
