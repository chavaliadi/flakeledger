import { apiFetch } from './client'
import type { ProjectRun } from './runs'

export interface FailedTestRef {
  testId: string
  suite: string
  name: string
}

export interface IngestResponse {
  run: ProjectRun
  duplicate: boolean
  failures: {
    blocking: FailedTestRef[]
    quarantined: FailedTestRef[]
  }
}

export interface UploadReportPayload {
  projectId: string
  xml: string
  apiKey: string
  externalId: string
  commitSha: string
  environment: string
}

export async function uploadReportRequest(
  payload: UploadReportPayload,
): Promise<IngestResponse> {
  const params = new URLSearchParams({
    projectId: payload.projectId,
    externalId: payload.externalId,
    commitSha: payload.commitSha,
    environment: payload.environment,
  })

  // skipAuthRedirect ensures a wrong project API key (401) shows a form error instead of logging the user out.
  return apiFetch<IngestResponse>(`/api/ingest?${params.toString()}`, {
    method: 'POST',
    rawBody: payload.xml,
    contentType: 'application/xml',
    headers: {
      Authorization: `Bearer ${payload.apiKey}`,
    },
    skipAuthRedirect: true,
  })
}
