import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import { releaseQuarantineRequest } from '../../api/quarantines'
import { queryKeys } from '../../api/queryKeys'

interface ReleaseQuarantineButtonProps {
  projectId: string
  quarantineId: string
  onReleased?: () => void
}

export function ReleaseQuarantineButton({
  projectId,
  quarantineId,
  onReleased,
}: ReleaseQuarantineButtonProps) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const releaseMutation = useMutation({
    mutationFn: () => releaseQuarantineRequest(projectId, quarantineId),
    onSuccess: () => {
      setConfirming(false)
      setError(null)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tests.allForProject(projectId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.quarantines.allForProject(projectId),
      })
      onReleased?.()
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) {
        return
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not release quarantine. Please try again.',
      )
      if (err instanceof ApiError && err.status === 404) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.tests.allForProject(projectId),
        })
        void queryClient.invalidateQueries({
          queryKey: queryKeys.quarantines.allForProject(projectId),
        })
      }
    },
  })

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setConfirming(true)
          setError(null)
        }}
        className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
      >
        Release
      </button>
    )
  }

  return (
    <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-2.5">
      <p className="text-xs text-amber-900">
        Release this test from quarantine? Future failures will block CI again.
      </p>
      {error ? (
        <p role="alert" className="text-xs text-red-900">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={releaseMutation.isPending}
          onClick={() => {
            setError(null)
            releaseMutation.mutate()
          }}
          className="rounded bg-amber-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {releaseMutation.isPending ? 'Releasing...' : 'Confirm release'}
        </button>
        <button
          type="button"
          disabled={releaseMutation.isPending}
          onClick={() => {
            setConfirming(false)
            setError(null)
          }}
          className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
