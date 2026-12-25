import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../api/client'
import {
  fetchProjects,
  type Project,
  type ProjectWithApiKeyResponse,
} from '../api/projects'
import {
  ApiKeyPanel,
  type RevealedApiKey,
} from '../components/projects/ApiKeyPanel'
import { CreateProjectForm } from '../components/projects/CreateProjectForm'
import { ProjectListItem } from '../components/projects/ProjectListItem'

const PROJECTS_QUERY_KEY = ['projects'] as const

export function ProjectsPage() {
  const queryClient = useQueryClient()
  const [revealedKey, setRevealedKey] = useState<RevealedApiKey | null>(null)

  const projectsQuery = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchProjects(signal),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  function handleCreated({ project, apiKey }: ProjectWithApiKeyResponse) {
    setRevealedKey({ projectName: project.name, apiKey, action: 'created' })
    queryClient.setQueryData<Project[]>(PROJECTS_QUERY_KEY, (current) => [
      project,
      ...(current ?? []),
    ])
  }

  function handleRotated({ project, apiKey }: ProjectWithApiKeyResponse) {
    setRevealedKey({ projectName: project.name, apiKey, action: 'rotated' })
    queryClient.setQueryData<Project[]>(PROJECTS_QUERY_KEY, (current) =>
      (current ?? []).map((item) => (item.id === project.id ? project : item)),
    )
  }

  const projects = projectsQuery.data ?? []

  return (
    <div className="space-y-6">
      <section aria-labelledby="projects-heading" className="space-y-1">
        <h1
          id="projects-heading"
          className="text-xl font-semibold tracking-tight text-slate-900"
        >
          Projects
        </h1>
        <p className="text-sm text-slate-600">
          Manage projects and API keys for uploading JUnit reports.
        </p>
      </section>

      {revealedKey ? (
        <ApiKeyPanel
          key={revealedKey.apiKey}
          revealedKey={revealedKey}
          onDismiss={() => setRevealedKey(null)}
        />
      ) : null}

      <CreateProjectForm onCreated={handleCreated} />

      <section aria-labelledby="project-list-heading" className="space-y-2">
        <h2
          id="project-list-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Your projects
        </h2>

        {projectsQuery.isLoading ? (
          <p
            role="status"
            className="rounded-md border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600"
          >
            Loading projects...
          </p>
        ) : projectsQuery.isError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
          >
            <p>
              {projectsQuery.error instanceof ApiError
                ? projectsQuery.error.message
                : 'Failed to load projects.'}
            </p>
            <button
              type="button"
              onClick={() => {
                void projectsQuery.refetch()
              }}
              className="shrink-0 self-start rounded border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100 sm:self-auto"
            >
              Retry
            </button>
          </div>
        ) : projects.length === 0 ? (
          <p className="rounded-md border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
            No projects yet. Create one above to generate an API key.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
            {projects.map((project) => (
              <ProjectListItem
                key={project.id}
                project={project}
                onRotated={handleRotated}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
