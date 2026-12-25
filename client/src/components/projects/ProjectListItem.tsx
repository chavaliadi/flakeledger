import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import {
  type Project,
  type ProjectWithApiKeyResponse,
  rotateProjectKeyRequest,
} from '../../api/projects'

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

interface ProjectListItemProps {
  project: Project
  onRotated: (result: ProjectWithApiKeyResponse) => void
}

export function ProjectListItem({ project, onRotated }: ProjectListItemProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  const [rotateError, setRotateError] = useState<string | null>(null)

  const rotateMutation = useMutation({
    mutationFn: rotateProjectKeyRequest,
    onSuccess: (result) => {
      setIsConfirming(false)
      setRotateError(null)
      onRotated(result)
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

  const createdLabel = formatCreatedDate(project.createdAt)
  const isRotating = rotateMutation.isPending

  return (
    <li className="space-y-3 px-4 py-3.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-900">
            {project.name}
          </p>
          {createdLabel ? (
            <p className="text-xs text-slate-500">Created {createdLabel}</p>
          ) : null}
        </div>

        {isConfirming ? null : (
          <button
            type="button"
            onClick={() => {
              setIsConfirming(true)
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
            Rotating replaces the current API key immediately. The old key will
            stop working right away.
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
                setIsConfirming(false)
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
}
