import { apiFetch } from './client'

export interface RunTotals {
  total: number
  passed: number
  failed: number
  skipped: number
}

export interface ProjectRun {
  id: string
  projectId: string
  externalId: string
  commitSha: string
  environment: string
  ranAt: string
  totals: RunTotals
}

export interface RunsPageResponse {
  runs: ProjectRun[]
  page: number
  pageSize: number
  totalItems: number
}

export async function fetchProjectRuns(
  projectId: string,
  page: number,
  signal?: AbortSignal,
): Promise<RunsPageResponse> {
  const params = new URLSearchParams({ page: String(page) })
  return apiFetch<RunsPageResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/runs?${params.toString()}`,
    { signal },
  )
}
