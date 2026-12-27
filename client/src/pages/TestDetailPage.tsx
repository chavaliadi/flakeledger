import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import {
  fetchTestDetail,
  type RankedTestSummary,
  type WindowDays,
} from '../api/tests'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/QueryStates'
import { StatusBadge } from '../components/StatusBadge'
import { useCurrentProject } from '../components/projects/projectContext'
import { QuarantinePanel } from '../components/quarantine/QuarantinePanel'
import { ResultTimeline } from '../components/tests/ResultTimeline'
import { TestHistoryList } from '../components/tests/TestHistoryList'
import { TestPairsTable } from '../components/tests/TestPairsTable'
import { formatSuite } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'

const VALID_DAYS: readonly WindowDays[] = [7, 30, 90]

function parseDays(raw: string | null): WindowDays {
  if (raw === '7') return 7
  if (raw === '90') return 90
  return 30
}

function buildReasonSentence(
  test: RankedTestSummary,
  days: WindowDays,
): string {
  if (test.status === 'insufficient-data') {
    return `This test has not run at least twice on any single commit and environment in the last ${days} days.`
  }
  const percent = Math.round(test.score * 100)
  const pairWord = test.comparablePairs === 1 ? 'pair' : 'pairs'
  if (test.status === 'consistent') {
    return `Gave consistent results across all ${test.comparablePairs} comparable ${pairWord} with 0 conflicts in the last ${days} days.`
  }
  return `Passed and failed on the same commit and environment in ${test.conflictingPairs} of ${test.comparablePairs} comparable ${pairWord} (${percent}%) in the last ${days} days.`
}

export function TestDetailPage() {
  const project = useCurrentProject()
  const { testId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const days = parseDays(searchParams.get('days'))

  const detailQuery = useQuery({
    queryKey: queryKeys.tests.detail(project.id, testId, days),
    queryFn: ({ signal }) => fetchTestDetail(project.id, testId, days, signal),
    enabled: testId.length > 0,
    retry: (failureCount, error) =>
      !(
        error instanceof ApiError &&
        (error.status === 400 || error.status === 401 || error.status === 404)
      ) && failureCount < 1,
  })

  useDocumentTitle(
    detailQuery.data
      ? `${detailQuery.data.test.name} - ${project.name}`
      : `Test - ${project.name}`,
  )

  const backToTestsUrl = `/projects/${encodeURIComponent(project.id)}${
    days === 30 ? '' : `?days=${days}`
  }`

  function handleDaysChange(nextDays: WindowDays) {
    const next = new URLSearchParams(searchParams)
    if (nextDays === 30) {
      next.delete('days')
    } else {
      next.set('days', String(nextDays))
    }
    setSearchParams(next)
  }

  if (detailQuery.isLoading) {
    return <LoadingState message="Loading test details..." />
  }

  if (detailQuery.isError) {
    const err = detailQuery.error
    if (err instanceof ApiError && (err.status === 400 || err.status === 404)) {
      const heading = err.status === 400 ? 'Invalid test ID' : 'Test not found'
      const body =
        err.status === 400
          ? 'The test ID in this URL is not valid.'
          : 'This test has not been recorded in this project.'
      return (
        <section className="space-y-3 rounded-md border border-slate-200 bg-white px-5 py-6">
          <h2 className="text-lg font-semibold text-slate-900">{heading}</h2>
          <p className="text-sm text-slate-600">{body}</p>
          <p className="text-sm">
            <Link
              to={backToTestsUrl}
              className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
            >
              Back to tests
            </Link>
          </p>
        </section>
      )
    }

    return (
      <ErrorState
        message={
          err instanceof ApiError ? err.message : 'Failed to load test details.'
        }
        onRetry={() => {
          void detailQuery.refetch()
        }}
      />
    )
  }

  const data = detailQuery.data
  if (!data) {
    return null
  }

  const { test, pairs, history } = data

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          to={backToTestsUrl}
          className="inline-flex items-center gap-1 rounded text-xs font-medium text-slate-600 hover:text-accent"
        >
          <span aria-hidden="true">&larr;</span>
          Tests
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={test.status} />
              {test.quarantine ? (
                <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  Quarantined
                </span>
              ) : null}
            </div>
            <h2 className="wrap-anywhere font-mono text-base font-semibold text-slate-900">
              {test.name}
            </h2>
            <p className="wrap-anywhere text-xs text-slate-500">
              {formatSuite(test.suite)}
            </p>
            <p className="text-sm text-slate-700">
              {buildReasonSentence(test, days)}
            </p>
          </div>

          <div
            role="group"
            aria-label="Time window"
            className="inline-flex shrink-0 self-start rounded border border-slate-300 bg-white p-0.5"
          >
            {VALID_DAYS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={days === option}
                onClick={() => handleDaysChange(option)}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  days === option
                    ? 'bg-accent text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {option}d
              </button>
            ))}
          </div>
        </div>
      </div>

      <QuarantinePanel
        key={test.testId}
        projectId={project.id}
        testId={test.testId}
        quarantine={test.quarantine}
      />

      {history.length === 0 ? (
        <EmptyState
          message={`No results recorded for this test in the last ${days} days.`}
          action={
            days !== 90 ? (
              <button
                type="button"
                onClick={() => handleDaysChange(90)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                View last 90 days
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ResultTimeline history={history} />
          <TestPairsTable pairs={pairs} />
          <TestHistoryList history={history} />
        </>
      )}
    </div>
  )
}
