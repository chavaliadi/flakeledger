import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/client'
import {
  createProjectRequest,
  fetchProjects,
  type Project,
  rotateProjectKeyRequest,
} from '../api/projects'

const PROJECTS_QUERY_KEY = ['projects'] as const

interface RevealedKey {
  projectName: string
  apiKey: string
  action: 'created' | 'rotated'
}

function formatCreatedDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function ProjectsPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [revealedKey, setRevealedKey] = useState<RevealedKey | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )
  const [confirmingProjectId, setConfirmingProjectId] = useState<string | null>(
    null,
  )
  const [rotateError, setRotateError] = useState<string | null>(null)

  const projectsQuery = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchProjects(signal),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

  const createMutation = useMutation({
    mutationFn: createProjectRequest,
    onSuccess: ({ project, apiKey }) => {
      setName('')
      setNameError(null)
      setCreateError(null)
      setCopyState('idle')
      setRevealedKey({ projectName: project.name, apiKey, action: 'created' })
      queryClient.setQueryData<Project[]>(PROJECTS_QUERY_KEY, (current) => [
        project,
        ...(current ?? []),
      ])
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          return
        }
        if (error.fields?.name) {
          setNameError(error.fields.name)
          setCreateError(null)
        } else {
          setNameError(null)
          setCreateError(error.message)
        }
        return
      }
      setNameError(null)
      setCreateError('Could not reach the server. Please try again.')
    },
  })

  const rotateMutation = useMutation({
    mutationFn: rotateProjectKeyRequest,
    onSuccess: ({ project, apiKey }) => {
      setConfirmingProjectId(null)
      setRotateError(null)
      setCopyState('idle')
      setRevealedKey({ projectName: project.name, apiKey, action: 'rotated' })
      queryClient.setQueryData<Project[]>(PROJECTS_QUERY_KEY, (current) =>
        (current ?? []).map((item) => (item.id === project.id ? project : item)),
      )
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) {
        return
      }
      setRotateError(
        error instanceof ApiError
          ? error.message
          : 'Could not rotate API key. Please try again.',
      )
    },
  })

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNameError(null)
    setCreateError(null)
    createMutation.mutate(name)
  }

  async function handleCopyKey() {
    if (!revealedKey) {
      return
    }
    try {
      await navigator.clipboard.writeText(revealedKey.apiKey)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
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
        <section
          aria-label="API key created"
          className="space-y-2.5 rounded-md border border-teal-300 bg-teal-50 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-teal-900">
                API key {revealedKey.action} for {revealedKey.projectName}
              </p>
              <p className="text-xs text-teal-900">
                You won&apos;t be able to see this again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRevealedKey(null)
                setCopyState('idle')
              }}
              className="rounded border border-teal-300 bg-white px-2 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100"
            >
              Dismiss
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 select-all break-all rounded border border-teal-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
              {revealedKey.apiKey}
            </code>
            <button
              type="button"
              onClick={() => {
                void handleCopyKey()
              }}
              className="shrink-0 rounded bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover"
            >
              {copyState === 'copied' ? 'Copied' : 'Copy key'}
            </button>
          </div>

          {copyState === 'failed' ? (
            <p className="text-xs text-teal-900">
              Copy failed. Select the key above and copy it manually.
            </p>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="create-project-heading" className="space-y-2">
        <h2
          id="create-project-heading"
          className="text-sm font-semibold text-slate-900"
        >
          New project
        </h2>
        <form
          noValidate
          onSubmit={handleCreateSubmit}
          className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
        >
          {createError ? (
            <p
              role="alert"
              className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {createError}
            </p>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1 space-y-1">
              <label
                htmlFor="project-name"
                className="block text-sm font-medium text-slate-800"
              >
                Project name
              </label>
              <input
                id="project-name"
                name="name"
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Web App"
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? 'project-name-error' : undefined}
                className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
              {nameError ? (
                <p id="project-name-error" className="text-xs text-red-800">
                  {nameError}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="shrink-0 rounded bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60 sm:mt-6"
            >
              {createMutation.isPending ? 'Creating...' : 'Create project'}
            </button>
          </div>
        </form>
      </section>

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
            {projects.map((project) => {
              const isConfirming = confirmingProjectId === project.id
              const isRotating =
                rotateMutation.isPending &&
                rotateMutation.variables === project.id
              const createdLabel = formatCreatedDate(project.createdAt)

              return (
                <li key={project.id} className="space-y-3 px-4 py-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {project.name}
                      </p>
                      {createdLabel ? (
                        <p className="text-xs text-slate-500">
                          Created {createdLabel}
                        </p>
                      ) : null}
                    </div>

                    {isConfirming ? null : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingProjectId(project.id)
                          setRotateError(null)
                        }}
                        className="shrink-0 self-start rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:self-auto"
                      >
                        Rotate key
                      </button>
                    )}
                  </div>

                  {isConfirming ? (
                    <div className="space-y-2.5 rounded border border-amber-300 bg-amber-50 p-3">
                      <p className="text-xs text-amber-900">
                        Rotating replaces the current API key immediately. The
                        old key will stop working right away.
                      </p>
                      {rotateError ? (
                        <p role="alert" className="text-xs text-red-900">
                          {rotateError}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isRotating}
                          onClick={() => {
                            setRotateError(null)
                            rotateMutation.mutate(project.id)
                          }}
                          className="rounded bg-amber-800 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isRotating ? 'Rotating...' : 'Confirm rotate'}
                        </button>
                        <button
                          type="button"
                          disabled={isRotating}
                          onClick={() => {
                            setConfirmingProjectId(null)
                            setRotateError(null)
                          }}
                          className="rounded border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
