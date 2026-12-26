import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { queryKeys } from '../api/queryKeys'
import { fetchProjectTests, type WindowDays } from '../api/tests'
import { Pagination } from '../components/Pagination'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/QueryStates'
import { useCurrentProject } from '../components/projects/projectContext'
import { TestSummaryBar } from '../components/tests/TestSummaryBar'
import { TestsTable } from '../components/tests/TestsTable'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { FlakinessStatus } from '../types/flakiness'

const VALID_DAYS: readonly WindowDays[] = [7, 30, 90]
const VALID_STATUSES = new Set<FlakinessStatus>([
  'confirmed',
  'suspected',
  'consistent',
  'insufficient-data',
])

function parseDays(raw: string | null): WindowDays {
  if (raw === '7') return 7
  if (raw === '90') return 90
  return 30
}

function parseStatus(raw: string | null): FlakinessStatus | undefined {
  if (raw && VALID_STATUSES.has(raw as FlakinessStatus)) {
    return raw as FlakinessStatus
  }
  return undefined
}

function parsePage(raw: string | null): number {
  if (!raw || !/^[1-9]\d*$/.test(raw)) {
    return 1
  }
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : 1
}

export function ProjectTestsPage() {
  const project = useCurrentProject()
  useDocumentTitle(`Tests - ${project.name}`)

  const [searchParams, setSearchParams] = useSearchParams()
  const days = parseDays(searchParams.get('days'))
  const status = parseStatus(searchParams.get('status'))
  const search = (searchParams.get('search') ?? '').trim().slice(0, 100)
  const page = parsePage(searchParams.get('page'))

  const [searchInput, setSearchInput] = useState(search)
  const [lastSyncedSearch, setLastSyncedSearch] = useState(search)

  // Keep input aligned on Back/Forward or Clear filters without overwriting active typing.
  if (lastSyncedSearch !== search) {
    setLastSyncedSearch(search)
    if (searchInput.trim().slice(0, 100) !== search) {
      setSearchInput(search)
    }
  }

  // Debounce search typing before updating URL query parameters.
  useEffect(() => {
    const trimmed = searchInput.trim().slice(0, 100)
    if (trimmed === search) {
      return
    }
    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (trimmed.length === 0) {
            next.delete('search')
          } else {
            next.set('search', trimmed)
          }
          next.delete('page')
          return next
        },
        { replace: true },
      )
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, searchInput, setSearchParams])

  const queryParams = {
    days,
    status,
    search: search.length > 0 ? search : undefined,
    page,
  }

  const testsQuery = useQuery({
    queryKey: queryKeys.tests.list(project.id, queryParams),
    queryFn: ({ signal }) => fetchProjectTests(project.id, queryParams, signal),
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  function updateParams(mutate: (next: URLSearchParams) => void) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      mutate(next)
      return next
    })
  }

  function applyPendingSearch(next: URLSearchParams) {
    const trimmed = searchInput.trim().slice(0, 100)
    if (trimmed !== search) {
      if (trimmed.length === 0) {
        next.delete('search')
      } else {
        next.set('search', trimmed)
      }
    }
  }

  function handleToggleStatus(target: FlakinessStatus) {
    updateParams((next) => {
      applyPendingSearch(next)
      if (status === target) {
        next.delete('status')
      } else {
        next.set('status', target)
      }
      next.delete('page')
    })
  }

  function handleDaysChange(nextDays: WindowDays) {
    updateParams((next) => {
      applyPendingSearch(next)
      if (nextDays === 30) {
        next.delete('days')
      } else {
        next.set('days', String(nextDays))
      }
      next.delete('page')
    })
  }

  function handleClearFilters() {
    setSearchInput('')
    updateParams((next) => {
      next.delete('status')
      next.delete('search')
      next.delete('page')
    })
  }

  function handlePageChange(nextPage: number) {
    updateParams((next) => {
      if (nextPage <= 1) {
        next.delete('page')
      } else {
        next.set('page', String(nextPage))
      }
    })
  }

  if (testsQuery.isLoading) {
    return <LoadingState message="Loading tests..." />
  }

  if (testsQuery.isError) {
    return (
      <ErrorState
        message={
          testsQuery.error instanceof ApiError
            ? testsQuery.error.message
            : 'Failed to load tests.'
        }
        onRetry={() => {
          void testsQuery.refetch()
        }}
      />
    )
  }

  const data = testsQuery.data
  if (!data) {
    return null
  }

  const hasActiveFilters = Boolean(status) || search.length > 0

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1 sm:max-w-sm">
          <label
            htmlFor="test-search"
            className="block text-xs font-medium text-slate-700"
          >
            Search suite or test name
          </label>
          <input
            id="test-search"
            type="search"
            value={searchInput}
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Filter tests..."
            className="block w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
          />
        </div>

        <div className="space-y-1">
          <span className="block text-xs font-medium text-slate-700">
            Time window
          </span>
          <div
            role="group"
            aria-label="Time window"
            className="inline-flex rounded border border-slate-300 bg-white p-0.5"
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

      <TestSummaryBar
        summary={data.summary}
        activeStatus={status}
        onToggleStatus={handleToggleStatus}
      />

      {data.summary.total === 0 ? (
        <EmptyState
          message={`No test results found in the last ${days} days.`}
          action={
            <Link
              to={`/projects/${encodeURIComponent(project.id)}/upload`}
              className="inline-flex rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              Upload a report
            </Link>
          }
        />
      ) : data.tests.length === 0 ? (
        <EmptyState
          message={
            hasActiveFilters && data.totalItems === 0
              ? 'No tests match the current filters.'
              : 'No tests on this page.'
          }
          action={
            hasActiveFilters && data.totalItems === 0 ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handlePageChange(1)}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Back to page 1
              </button>
            )
          }
        />
      ) : (
        <>
          <TestsTable projectId={project.id} days={days} tests={data.tests} />
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            totalItems={data.totalItems}
            onPageChange={handlePageChange}
            isFetching={testsQuery.isFetching}
          />
        </>
      )}
    </div>
  )
}
