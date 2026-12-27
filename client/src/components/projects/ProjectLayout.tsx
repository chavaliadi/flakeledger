import { useQuery } from '@tanstack/react-query'
import { Link, NavLink, Outlet, useMatch, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { fetchProject } from '../../api/projects'
import { queryKeys } from '../../api/queryKeys'
import { ErrorState, LoadingState } from '../QueryStates'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

function tabClassName({ isActive }: { isActive: boolean }): string {
  return isActive
    ? 'whitespace-nowrap border-b-2 border-accent px-1 pb-2.5 text-sm font-medium text-accent'
    : 'whitespace-nowrap border-b-2 border-transparent px-1 pb-2.5 text-sm font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900'
}

export function ProjectLayout() {
  const { projectId = '' } = useParams()
  const isTestsIndex = useMatch({ path: '/projects/:projectId', end: true })
  const isTestDetail = useMatch({
    path: '/projects/:projectId/tests/:testId',
    end: true,
  })
  const isTestsActive = Boolean(isTestsIndex) || Boolean(isTestDetail)

  const projectQuery = useQuery({
    queryKey: queryKeys.projects.detail(projectId),
    queryFn: ({ signal }) => fetchProject(projectId, signal),
    enabled: projectId.length > 0,
    retry: (failureCount, error) =>
      !(
        error instanceof ApiError &&
        (error.status === 400 || error.status === 401 || error.status === 404)
      ) && failureCount < 1,
  })

  useDocumentTitle(projectQuery.data?.name ?? 'Project')

  if (projectQuery.isLoading) {
    return <LoadingState message="Loading project..." />
  }

  if (projectQuery.isError) {
    const isNotFound =
      projectQuery.error instanceof ApiError &&
      (projectQuery.error.status === 400 || projectQuery.error.status === 404)

    if (isNotFound) {
      return (
        <section
          aria-labelledby="project-not-found-heading"
          className="space-y-3 rounded-md border border-slate-200 bg-white px-5 py-6"
        >
          <h1
            id="project-not-found-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Project not found
          </h1>
          <p className="text-sm text-slate-600">
            This project does not exist or you do not have access to it.
          </p>
          <p className="text-sm">
            <Link
              to="/projects"
              className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
            >
              Back to projects
            </Link>
          </p>
        </section>
      )
    }

    return (
      <ErrorState
        message={
          projectQuery.error instanceof ApiError
            ? projectQuery.error.message
            : 'Failed to load project.'
        }
        onRetry={() => {
          void projectQuery.refetch()
        }}
      />
    )
  }

  const project = projectQuery.data
  if (!project) {
    return null
  }

  const basePath = `/projects/${encodeURIComponent(project.id)}`

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1 rounded text-xs font-medium text-slate-600 hover:text-accent"
        >
          <span aria-hidden="true">&larr;</span>
          Projects
        </Link>

        <h1 className="wrap-anywhere text-xl font-semibold tracking-tight text-slate-900">
          {project.name}
        </h1>

        <nav
          aria-label="Project sections"
          className="-mb-px flex gap-5 overflow-x-auto border-b border-slate-200"
        >
          <Link
            to={basePath}
            aria-current={isTestsActive ? 'page' : undefined}
            className={tabClassName({ isActive: isTestsActive })}
          >
            Tests
          </Link>
          <NavLink to={`${basePath}/runs`} className={tabClassName}>
            Runs
          </NavLink>
          <NavLink to={`${basePath}/quarantine`} className={tabClassName}>
            Quarantine
          </NavLink>
          <NavLink to={`${basePath}/upload`} className={tabClassName}>
            Upload
          </NavLink>
        </nav>
      </div>

      <Outlet context={{ project }} />
    </div>
  )
}
