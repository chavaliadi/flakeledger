import type { TestHistoryEntry } from '../../api/tests'
import { formatDuration } from '../../lib/format'
import { RelativeTime } from '../RelativeTime'
import { ShortCommit } from '../ShortCommit'

function statusBadgeMeta(status: TestHistoryEntry['status']): {
  label: string
  className: string
} {
  if (status === 'passed') {
    return {
      label: 'Passed',
      className: 'border-teal-300 bg-teal-50 text-teal-900',
    }
  }
  if (status === 'failed') {
    return {
      label: 'Failed',
      className: 'border-red-300 bg-red-50 text-red-900',
    }
  }
  return {
    label: 'Skipped',
    className: 'border-slate-300 bg-slate-100 text-slate-700',
  }
}

interface TestHistoryListProps {
  history: readonly TestHistoryEntry[]
}

export function TestHistoryList({ history }: TestHistoryListProps) {
  return (
    <section aria-labelledby="history-heading" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="history-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Result history
        </h2>
        <p className="text-xs text-slate-500">
          Latest {history.length} {history.length === 1 ? 'result' : 'results'}
        </p>
      </div>

      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
        {history.map((entry, index) => {
          const badge = statusBadgeMeta(entry.status)
          return (
            <li
              key={`${entry.runId}-${index}`}
              className="space-y-2 px-4 py-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded border px-2 py-0.5 font-medium ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                  <ShortCommit commitSha={entry.commitSha} />
                  <code className="min-w-0 wrap-anywhere font-mono text-slate-700">
                    {entry.environment}
                  </code>
                  <span className="tabular-nums text-slate-500">
                    {formatDuration(entry.durationMs)}
                  </span>
                </div>
                <span className="text-slate-500">
                  <RelativeTime isoDate={entry.ranAt} />
                </span>
              </div>

              <p className="wrap-anywhere text-slate-500">
                Run <code className="font-mono text-slate-700">{entry.externalId}</code>
              </p>

              {entry.message ? (
                <details className="rounded border border-slate-200 bg-slate-50">
                  <summary className="cursor-pointer select-none px-2.5 py-1.5 font-medium text-slate-700 hover:text-slate-900">
                    Show message
                  </summary>
                  <pre className="whitespace-pre-wrap wrap-anywhere border-t border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-800">
                    {entry.message}
                  </pre>
                </details>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
