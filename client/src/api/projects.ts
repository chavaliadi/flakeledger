import { apiFetch } from './client'

export interface Project {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

interface ProjectsListResponse {
  projects: Project[]
}

export interface ProjectWithApiKeyResponse {
  project: Project
  apiKey: string
}

interface ProjectResponse {
  project: Project
}

export async function fetchProjects(signal?: AbortSignal): Promise<Project[]> {
  const data = await apiFetch<ProjectsListResponse>('/api/projects', { signal })
  return data.projects
}

export async function fetchProject(
  projectId: string,
  signal?: AbortSignal,
): Promise<Project> {
  const data = await apiFetch<ProjectResponse>(
    `/api/projects/${encodeURIComponent(projectId)}`,
    { signal },
  )
  return data.project
}

export async function createProjectRequest(
  name: string,
): Promise<ProjectWithApiKeyResponse> {
  return apiFetch<ProjectWithApiKeyResponse>('/api/projects', {
    method: 'POST',
    body: { name },
  })
}

export async function rotateProjectKeyRequest(
  projectId: string,
): Promise<ProjectWithApiKeyResponse> {
  return apiFetch<ProjectWithApiKeyResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/rotate-key`,
    { method: 'POST' },
  )
}
