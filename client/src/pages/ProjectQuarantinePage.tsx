import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { fetchQuarantines } from '../api/quarantines'
import { queryKeys } from '../api/queryKeys'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/QueryStates'
import { RelativeTime } from '../components/RelativeTime'
import { useCurrentProject } from '../components/projects/projectContext'
import { ReleaseQuarantineButton } from '../components/quarantine/ReleaseQuarantineButton'
import { formatSuite } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function ProjectQuarantinePage() {
  const project = useCurrentProject()
  useDocumentTitle(`Quarantine - ${project.name}`)

  const [searchParams, setSearchParams] = useSearchParams()
  const state: 'active' | 'all' =
    searchParams.get('state') === 'all' ? 'all' : 'active'

  const query = useQuery({
    queryKey: queryKeys.quarantines.list(project.id, state),
    queryFn: ({ signal }) => fetchQuarantines(project.id, state, signal),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  function handleStateChange(nextState: 'active' | 'all') {
    const next = new URLSearchParams(searchParams)
    if (nextState === 'active') {
      next.delete('state')
    } else {
      next.set('state', 'all')
    }
    setSearchParams(next)
  }

  return (
    <section aria-labelledby="quarantine-page-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2
            id="quarantine-page-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Quarantine list
          </h2>
          <p className="text-xs text-slate-600">
            A quarantined test still runs and is still tracked, but its failure
            does not block CI.
          </p>
        </div>

        <div
          role="group"
          aria-label="Quarantine filter"
          className="inline-flex shrink-0 self-start rounded border border-slate-300 bg-white p-0.5 sm:self-auto"
        >
          {(['active', 'all'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={state === option}
              onClick={() => handleStateChange(option)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                state === option
                  ? 'bg-accent text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {option === 'active' ? 'Active' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <LoadingState message="Loading quarantines..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiError
              ? query.error.message
              : 'Failed to load quarantines.'
          }
          onRetry={() => {
            void query.refetch()
          }}
        />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState
          message={
            state === 'active'
              ? 'No tests are currently quarantined.'
              : 'No quarantine history yet.'
          }
        />
      ) : (
        <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {query.data.map((item) => {
            const testUrl = `/projects/${encodeURIComponent(project.id)}/tests/${encodeURIComponent(item.testId)}`
            return (
              <li key={item.id} className="space-y-3 px-4 py-3.5 text-xs">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={testUrl}
                        className="wrap-anywhere rounded font-mono font-medium text-slate-900 hover:text-accent hover:underline hover:underline-offset-4"
                      >
                        {item.name}
                      </Link>
                      {item.releasedAt ? (
                        <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          Released
                        </span>
                      ) : (
                        <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="wrap-anywhere text-slate-500">
                      {formatSuite(item.suite)}
                    </p>
                    <p className="wrap-anywhere text-slate-800">{item.reason}</p>
                  </div>

                  {item.releasedAt ? null : (
                    <div className="shrink-0 self-start sm:self-auto">
                      <ReleaseQuarantineButton
                        projectId={project.id}
                        quarantineId={item.id}
                      />
                    </div>
                  )}
                </div>

                <dl className="flex flex-wrap gap-x-5 gap-y-1 text-slate-600">
                  <div>
                    <dt className="inline font-medium text-slate-500">
                      Owner:{' '}
                    </dt>
                    <dd className="inline wrap-anywhere text-slate-800">
                      {item.owner}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-medium text-slate-500">
                      Started:{' '}
                    </dt>
                    <dd className="inline">
                      <RelativeTime isoDate={item.createdAt} />
                    </dd>
                  </div>
                  {item.releasedAt ? (
                    <div>
                      <dt className="inline font-medium text-slate-500">
                        Released:{' '}
                      </dt>
                      <dd className="inline">
                        <RelativeTime isoDate={item.releasedAt} />
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
