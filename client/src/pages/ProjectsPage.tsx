import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../api/client'
import {
  fetchProjects,
  type Project,
  type ProjectWithApiKeyResponse,
} from '../api/projects'
import { queryKeys } from '../api/queryKeys'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/QueryStates'
import {
  ApiKeyPanel,
  type RevealedApiKey,
} from '../components/projects/ApiKeyPanel'
import { CreateProjectForm } from '../components/projects/CreateProjectForm'
import { ProjectListItem } from '../components/projects/ProjectListItem'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function ProjectsPage() {
  useDocumentTitle('Projects')
  const queryClient = useQueryClient()
  const [revealedKey, setRevealedKey] = useState<RevealedApiKey | null>(null)

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects.all,
    queryFn: ({ signal }) => fetchProjects(signal),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  function handleCreated({ project, apiKey }: ProjectWithApiKeyResponse) {
    setRevealedKey({ projectName: project.name, apiKey, action: 'created' })
    queryClient.setQueryData<Project[]>(queryKeys.projects.all, (current) =>
      current ? [project, ...current] : undefined,
    )
    void queryClient.invalidateQueries({
      queryKey: queryKeys.projects.all,
      exact: true,
    })
  }

  function handleRotated({ project, apiKey }: ProjectWithApiKeyResponse) {
    setRevealedKey({ projectName: project.name, apiKey, action: 'rotated' })
    queryClient.setQueryData<Project[]>(queryKeys.projects.all, (current) =>
      current
        ? current.map((item) => (item.id === project.id ? project : item))
        : undefined,
    )
    void queryClient.invalidateQueries({
      queryKey: queryKeys.projects.all,
      exact: true,
    })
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
          <LoadingState message="Loading projects..." />
        ) : projectsQuery.isError ? (
          <ErrorState
            message={
              projectsQuery.error instanceof ApiError
                ? projectsQuery.error.message
                : 'Failed to load projects.'
            }
            onRetry={() => {
              void projectsQuery.refetch()
            }}
          />
        ) : projects.length === 0 ? (
          <EmptyState message="No projects yet. Create one above to generate an API key." />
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
