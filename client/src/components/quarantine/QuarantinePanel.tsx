import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../../api/client'
import { createQuarantineRequest } from '../../api/quarantines'
import { queryKeys } from '../../api/queryKeys'
import type { TestQuarantineSummary } from '../../api/tests'
import { RelativeTime } from '../RelativeTime'
import { ReleaseQuarantineButton } from './ReleaseQuarantineButton'

interface QuarantinePanelProps {
  projectId: string
  testId: string
  quarantine: TestQuarantineSummary | null
}

export function QuarantinePanel({
  projectId,
  testId,
  quarantine,
}: QuarantinePanelProps) {
  const queryClient = useQueryClient()
  const [owner, setOwner] = useState('')
  const [reason, setReason] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [conflictNotice, setConflictNotice] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: () =>
      createQuarantineRequest(projectId, { testId, owner, reason }),
    onSuccess: () => {
      setOwner('')
      setReason('')
      setFieldErrors({})
      setFormError(null)
      setConflictNotice(null)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tests.allForProject(projectId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.quarantines.allForProject(projectId),
      })
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          return
        }
        if (err.status === 409) {
          setFieldErrors({})
          setFormError(null)
          setConflictNotice('Someone else already quarantined this test.')
          void queryClient.invalidateQueries({
            queryKey: queryKeys.tests.allForProject(projectId),
          })
          void queryClient.invalidateQueries({
            queryKey: queryKeys.quarantines.allForProject(projectId),
          })
          return
        }
        if (err.fields) {
          setFieldErrors(err.fields)
          setFormError(null)
        } else {
          setFieldErrors({})
          setFormError(err.message)
        }
        return
      }
      setFieldErrors({})
      setFormError('Could not quarantine this test. Please try again.')
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFieldErrors({})
    setFormError(null)
    setConflictNotice(null)
    createMutation.mutate()
  }

  return (
    <section
      aria-labelledby="quarantine-heading"
      className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="space-y-1">
        <h2
          id="quarantine-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Quarantine
        </h2>
        <p className="text-xs text-slate-600">
          A quarantined test still runs and is still tracked, but its failure
          does not block CI.
        </p>
      </div>

      {conflictNotice ? (
        <p
          role="alert"
          className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {conflictNotice}
        </p>
      ) : null}

      {quarantine ? (
        <div className="space-y-3 rounded border border-slate-200 bg-slate-50 p-3 text-sm">
          <dl className="grid gap-2 text-xs sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="font-medium text-slate-500">Owner</dt>
              <dd className="mt-0.5 wrap-anywhere text-slate-900">
                {quarantine.owner}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-medium text-slate-500">Since</dt>
              <dd className="mt-0.5 text-slate-900">
                <RelativeTime isoDate={quarantine.createdAt} />
              </dd>
            </div>
            <div className="min-w-0 sm:col-span-3">
              <dt className="font-medium text-slate-500">Reason</dt>
              <dd className="mt-0.5 wrap-anywhere text-slate-900">
                {quarantine.reason}
              </dd>
            </div>
          </dl>

          <ReleaseQuarantineButton
            projectId={projectId}
            quarantineId={quarantine.id}
            onReleased={() => {
              setConflictNotice(null)
              setFormError(null)
              setFieldErrors({})
            }}
          />
        </div>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-3">
          {formError ? (
            <p
              role="alert"
              className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
            >
              {formError}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="quarantine-owner"
                className="block text-xs font-medium text-slate-800"
              >
                Owner
              </label>
              <input
                id="quarantine-owner"
                name="owner"
                type="text"
                required
                value={owner}
                onChange={(event) => setOwner(event.target.value)}
                placeholder="e.g. Checkout team"
                aria-invalid={Boolean(fieldErrors.owner)}
                aria-describedby={
                  fieldErrors.owner ? 'quarantine-owner-error' : undefined
                }
                className="block w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
              {fieldErrors.owner ? (
                <p id="quarantine-owner-error" className="text-xs text-red-800">
                  {fieldErrors.owner}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="quarantine-reason"
                className="block text-xs font-medium text-slate-800"
              >
                Reason
              </label>
              <input
                id="quarantine-reason"
                name="reason"
                type="text"
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. Intermittent timeout in CI"
                aria-invalid={Boolean(fieldErrors.reason)}
                aria-describedby={
                  fieldErrors.reason ? 'quarantine-reason-error' : undefined
                }
                className="block w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
              {fieldErrors.reason ? (
                <p id="quarantine-reason-error" className="text-xs text-red-800">
                  {fieldErrors.reason}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {createMutation.isPending ? 'Quarantining...' : 'Quarantine test'}
          </button>
        </form>
      )}
    </section>
  )
}
