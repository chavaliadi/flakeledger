import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../../api/client'
import {
  createProjectRequest,
  type ProjectWithApiKeyResponse,
} from '../../api/projects'

interface CreateProjectFormProps {
  onCreated: (result: ProjectWithApiKeyResponse) => void
}

export function CreateProjectForm({ onCreated }: CreateProjectFormProps) {
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: createProjectRequest,
    onSuccess: (result) => {
      setName('')
      setNameError(null)
      setCreateError(null)
      onCreated(result)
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNameError(null)
    setCreateError(null)
    createMutation.mutate(name)
  }

  return (
    <section aria-labelledby="create-project-heading" className="space-y-2">
      <h2
        id="create-project-heading"
        className="text-sm font-semibold text-slate-900"
      >
        New project
      </h2>
      <form
        noValidate
        onSubmit={handleSubmit}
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
  )
}
