import type { FlakinessStatus } from '../types/flakiness'

export interface TestsQueryParams {
  days: 7 | 30 | 90
  status?: FlakinessStatus
  search?: string
  page: number
}

export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  projects: {
    all: ['projects'] as const,
    detail: (projectId: string) => ['projects', projectId] as const,
  },
  runs: {
    allForProject: (projectId: string) =>
      ['projects', projectId, 'runs'] as const,
    list: (projectId: string, page: number) =>
      ['projects', projectId, 'runs', { page }] as const,
  },
  tests: {
    allForProject: (projectId: string) =>
      ['projects', projectId, 'tests'] as const,
    list: (projectId: string, params: TestsQueryParams) =>
      ['projects', projectId, 'tests', 'list', params] as const,
    detail: (projectId: string, testId: string, days: 7 | 30 | 90) =>
      ['projects', projectId, 'tests', 'detail', testId, { days }] as const,
  },
  quarantines: {
    allForProject: (projectId: string) =>
      ['projects', projectId, 'quarantines'] as const,
    list: (projectId: string, state: 'active' | 'all') =>
      ['projects', projectId, 'quarantines', { state }] as const,
  },
}
