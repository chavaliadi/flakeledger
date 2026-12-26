import type { FlakinessStatus } from '../types/flakiness'
import { apiFetch } from './client'
import type { TestsQueryParams } from './queryKeys'

export type WindowDays = 7 | 30 | 90

export interface TestQuarantineSummary {
  id: string
  owner: string
  reason: string
  createdAt: string
}

export interface RankedTestSummary {
  testId: string
  suite: string
  name: string
  status: FlakinessStatus
  score: number
  comparablePairs: number
  conflictingPairs: number
  passed: number
  failed: number
  skipped: number
  lastRanAt: string
  quarantine: TestQuarantineSummary | null
}

export interface TestsSummaryCounts {
  total: number
  confirmed: number
  suspected: number
  consistent: number
  insufficientData: number
  quarantined: number
}

export interface TestsListResponse {
  tests: RankedTestSummary[]
  summary: TestsSummaryCounts
  days: WindowDays
  page: number
  pageSize: number
  totalItems: number
}

export interface TestPairDetail {
  commitSha: string
  environment: string
  passed: number
  failed: number
  skipped: number
  isConflicting: boolean
  lastRanAt: string
}

export interface TestHistoryEntry {
  runId: string
  externalId: string
  commitSha: string
  environment: string
  status: 'passed' | 'failed' | 'skipped'
  durationMs: number
  message: string | null
  ranAt: string
}

export interface TestDetailResponse {
  test: RankedTestSummary
  days: WindowDays
  pairs: TestPairDetail[]
  history: TestHistoryEntry[]
}

export async function fetchProjectTests(
  projectId: string,
  params: TestsQueryParams,
  signal?: AbortSignal,
): Promise<TestsListResponse> {
  const query = new URLSearchParams({
    days: String(params.days),
    page: String(params.page),
  })
  if (params.status) {
    query.set('status', params.status)
  }
  if (params.search) {
    query.set('search', params.search)
  }

  return apiFetch<TestsListResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/tests?${query.toString()}`,
    { signal },
  )
}

export async function fetchTestDetail(
  projectId: string,
  testId: string,
  days: WindowDays,
  signal?: AbortSignal,
): Promise<TestDetailResponse> {
  const query = new URLSearchParams({ days: String(days) })
  return apiFetch<TestDetailResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/tests/${encodeURIComponent(testId)}?${query.toString()}`,
    { signal },
  )
}
