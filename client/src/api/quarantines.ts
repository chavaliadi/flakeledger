import { apiFetch } from './client'

export interface QuarantineRecord {
  id: string
  testId: string
  suite: string
  name: string
  owner: string
  reason: string
  createdAt: string
  releasedAt: string | null
}

interface QuarantinesListResponse {
  quarantines: QuarantineRecord[]
}

interface QuarantineResponse {
  quarantine: QuarantineRecord
}

export interface CreateQuarantinePayload {
  testId: string
  owner: string
  reason: string
}

export async function fetchQuarantines(
  projectId: string,
  state: 'active' | 'all',
  signal?: AbortSignal,
): Promise<QuarantineRecord[]> {
  const query = new URLSearchParams({ state })
  const data = await apiFetch<QuarantinesListResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/quarantines?${query.toString()}`,
    { signal },
  )
  return data.quarantines
}

export async function createQuarantineRequest(
  projectId: string,
  payload: CreateQuarantinePayload,
): Promise<QuarantineRecord> {
  const data = await apiFetch<QuarantineResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/quarantines`,
    { method: 'POST', body: payload },
  )
  return data.quarantine
}

export async function releaseQuarantineRequest(
  projectId: string,
  quarantineId: string,
): Promise<QuarantineRecord> {
  const data = await apiFetch<QuarantineResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/quarantines/${encodeURIComponent(quarantineId)}`,
    { method: 'DELETE' },
  )
  return data.quarantine
}
