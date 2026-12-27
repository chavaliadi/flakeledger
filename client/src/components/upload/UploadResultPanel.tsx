import { Link } from 'react-router'
import type { FailedTestRef, IngestResponse } from '../../api/ingest'
import { formatSuite } from '../../lib/format'

interface FailureListProps {
  projectId: string
  heading: string
  items: readonly FailedTestRef[]
  toneClass: string
}

function FailureList({
  projectId,
  heading,
  items,
  toneClass,
}: FailureListProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <div className="space-y-1.5">
      <p className={`text-xs font-semibold ${toneClass}`}>
        {heading} ({items.length})
      </p>
      <ul className="divide-y divide-slate-200 rounded border border-slate-200 bg-white text-xs">
        {items.map((item) => (
          <li key={item.testId} className="px-3 py-2">
            <Link
              to={`/projects/${encodeURIComponent(projectId)}/tests/${encodeURIComponent(item.testId)}`}
              className="wrap-anywhere rounded font-mono font-medium text-slate-900 hover:text-accent hover:underline hover:underline-offset-4"
            >
              {item.name}
            </Link>
            <p className="wrap-anywhere text-slate-500">
              {formatSuite(item.suite)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

interface UploadResultPanelProps {
  projectId: string
  result: IngestResponse
}

export function UploadResultPanel({
  projectId,
  result,
}: UploadResultPanelProps) {
  const { run, duplicate, failures } = result

  return (
    <section
      aria-label="Upload result"
      className="space-y-3 rounded-md border border-teal-300 bg-teal-50 p-4"
    >
      <div className="space-y-1">
        <p className="wrap-anywhere text-sm font-semibold text-teal-900">
          {duplicate
            ? `Run ${run.externalId} was already uploaded`
            : `Uploaded run ${run.externalId}`}
        </p>
        {duplicate ? (
          <p className="text-xs text-teal-900">
            Nothing was changed. Showing the previously saved run and its
            failure summary.
          </p>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded border border-teal-200 bg-white px-3 py-2">
          <dt className="text-slate-500">Total</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
            {run.totals.total}
          </dd>
        </div>
        <div className="rounded border border-teal-200 bg-white px-3 py-2">
          <dt className="text-slate-500">Passed</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-teal-800">
            {run.totals.passed}
          </dd>
        </div>
        <div className="rounded border border-teal-200 bg-white px-3 py-2">
          <dt className="text-slate-500">Failed</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-red-800">
            {run.totals.failed}
          </dd>
        </div>
        <div className="rounded border border-teal-200 bg-white px-3 py-2">
          <dt className="text-slate-500">Skipped</dt>
          <dd className="mt-0.5 text-base font-semibold tabular-nums text-slate-700">
            {run.totals.skipped}
          </dd>
        </div>
      </dl>

      <FailureList
        projectId={projectId}
        heading="Blocking failures"
        items={failures.blocking}
        toneClass="text-red-900"
      />
      <FailureList
        projectId={projectId}
        heading="Quarantined failures (non-blocking)"
        items={failures.quarantined}
        toneClass="text-amber-900"
      />

      {failures.blocking.length === 0 && failures.quarantined.length === 0 ? (
        <p className="text-xs text-teal-900">No failing tests in this run.</p>
      ) : null}
    </section>
  )
}
