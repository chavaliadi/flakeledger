import type { ReactNode } from 'react'

interface LoadingStateProps {
  message?: string
}

export function LoadingState({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <p
      role="status"
      className="rounded-md border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600"
    >
      {message}
    </p>
  )
}

interface ErrorStateProps {
  message: string
  onRetry?: () => void
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <p>{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 self-start rounded border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100 sm:self-auto"
        >
          Retry
        </button>
      ) : null}
    </div>
  )
}

interface EmptyStateProps {
  message: string
  action?: ReactNode
}

export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <p>{message}</p>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
