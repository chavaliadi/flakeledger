import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { fetchProjectRuns } from '../api/runs'
import { Pagination } from '../components/Pagination'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/QueryStates'
import { RelativeTime } from '../components/RelativeTime'
import { ShortCommit } from '../components/ShortCommit'
import { useCurrentProject } from '../components/projects/projectContext'
import { useDocumentTitle } from '../lib/useDocumentTitle'

function parsePage(raw: string | null): number {
  if (!raw || !/^[1-9]\d*$/.test(raw)) {
    return 1
  }
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : 1
}

export function ProjectRunsPage() {
  const project = useCurrentProject()
  useDocumentTitle(`Runs - ${project.name}`)

  const [searchParams, setSearchParams] = useSearchParams()
  const page = parsePage(searchParams.get('page'))

  const runsQuery = useQuery({
    queryKey: queryKeys.runs.list(project.id, page),
    queryFn: ({ signal }) => fetchProjectRuns(project.id, page, signal),
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  function handlePageChange(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) {
      next.delete('page')
    } else {
      next.set('page', String(nextPage))
    }
    setSearchParams(next)
  }

  if (runsQuery.isLoading) {
    return <LoadingState message="Loading runs..." />
  }

  if (runsQuery.isError) {
    return (
      <ErrorState
        message={
          runsQuery.error instanceof ApiError
            ? runsQuery.error.message
            : 'Failed to load runs.'
        }
        onRetry={() => {
          void runsQuery.refetch()
        }}
      />
    )
  }

  const data = runsQuery.data
  if (!data || data.runs.length === 0) {
    return (
      <EmptyState
        message={
          page > 1
            ? 'No runs on this page.'
            : 'No CI runs uploaded yet for this project.'
        }
        action={
          page > 1 ? (
            <button
              type="button"
              onClick={() => handlePageChange(1)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Back to page 1
            </button>
          ) : (
            <Link
              to={`/projects/${encodeURIComponent(project.id)}/upload`}
              className="inline-flex rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Upload a report
            </Link>
          )
        }
      />
    )
  }

  return (
    <section aria-labelledby="runs-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="runs-heading" className="text-sm font-semibold text-slate-900">
          CI runs
        </h2>
        <p className="text-xs text-slate-500">
          {data.totalItems} {data.totalItems === 1 ? 'run' : 'runs'}
        </p>
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-md border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th scope="col" className="px-3 py-2.5 lg:px-4">
                Run ID
              </th>
              <th scope="col" className="w-22 px-3 py-2.5 lg:px-4">
                Commit
              </th>
              <th scope="col" className="w-36 px-3 py-2.5 lg:w-48 lg:px-4">
                Environment
              </th>
              <th scope="col" className="w-18 px-3 py-2.5 lg:w-20 lg:px-4">
                Passed
              </th>
              <th scope="col" className="w-18 px-3 py-2.5 lg:w-20 lg:px-4">
                Failed
              </th>
              <th scope="col" className="w-20 px-3 py-2.5 lg:w-22 lg:px-4">
                Skipped
              </th>
              <th
                scope="col"
                className="w-28 px-3 py-2.5 text-right lg:w-32 lg:px-4"
              >
                Ran
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.runs.map((run) => (
              <tr key={run.id} className="align-top hover:bg-slate-50/70">
                <td className="wrap-anywhere px-3 py-2.5 font-mono text-xs text-slate-900 lg:px-4">
                  {run.externalId}
                </td>
                <td className="px-3 py-2.5 lg:px-4">
                  <ShortCommit commitSha={run.commitSha} />
                </td>
                <td className="wrap-anywhere px-3 py-2.5 font-mono text-xs text-slate-700 lg:px-4">
                  {run.environment}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-xs font-medium text-teal-800 lg:px-4">
                  {run.totals.passed}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-xs font-medium text-red-800 lg:px-4">
                  {run.totals.failed}
                </td>
                <td className="px-3 py-2.5 tabular-nums text-xs text-slate-600 lg:px-4">
                  {run.totals.skipped}
                </td>
                <td className="px-3 py-2.5 text-right text-xs text-slate-600 lg:px-4">
                  <RelativeTime isoDate={run.ranAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked rows */}
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white md:hidden">
        {data.runs.map((run) => (
          <li key={run.id} className="space-y-1.5 px-4 py-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <code className="min-w-0 wrap-anywhere font-mono font-medium text-slate-900">
                {run.externalId}
              </code>
              <span className="shrink-0 text-slate-500">
                <RelativeTime isoDate={run.ranAt} />
              </span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
              <ShortCommit commitSha={run.commitSha} />
              <code className="min-w-0 wrap-anywhere font-mono">
                {run.environment}
              </code>
            </div>
            <p className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              <span className="font-medium text-teal-800">
                {run.totals.passed} passed
              </span>
              <span className="font-medium text-red-800">
                {run.totals.failed} failed
              </span>
              <span className="text-slate-600">
                {run.totals.skipped} skipped
              </span>
            </p>
          </li>
        ))}
      </ul>

      <Pagination
        page={data.page}
        pageSize={data.pageSize}
        totalItems={data.totalItems}
        onPageChange={handlePageChange}
        isFetching={runsQuery.isFetching}
      />
    </section>
  )
}
