import { StatusBadge } from '../components/StatusBadge'
import type { FlakinessStatus } from '../types/flakiness'

interface StatusEntry {
  status: FlakinessStatus
  description: string
}

const STATUS_ENTRIES: readonly StatusEntry[] = [
  {
    status: 'insufficient-data',
    description:
      'No comparable pairs yet. A pair needs 2 or more pass/fail results.',
  },
  {
    status: 'consistent',
    description: '0 conflicting pairs across all comparable pairs.',
  },
  {
    status: 'suspected',
    description: '1 conflicting pair with at least one pass and one failure.',
  },
  {
    status: 'confirmed',
    description:
      '2 or more conflicting pairs with at least one pass and one failure.',
  },
]

export function HomePage() {
  return (
    <div className="space-y-6">
      <section aria-labelledby="about-heading" className="space-y-2">
        <h1
          id="about-heading"
          className="text-xl font-semibold tracking-tight text-slate-900"
        >
          Flaky test detection
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-700">
          A flaky test passes and fails on the same code. Teams re-run CI, lose
          trust in the suite, and miss real regressions.
        </p>
      </section>

      <section aria-labelledby="statuses-heading" className="space-y-3">
        <h2
          id="statuses-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Flake statuses
        </h2>

        <dl className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {STATUS_ENTRIES.map(({ status, description }) => (
            <div
              key={status}
              className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <dt className="flex shrink-0 items-center gap-2 sm:w-40">
                <StatusBadge status={status} />
              </dt>
              <dd className="min-w-0 flex-1 text-sm text-slate-700">
                <code className="mr-2 font-mono text-xs text-slate-500">
                  {status}
                </code>
                <span>{description}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="flake-rule-heading" className="space-y-3">
        <h2
          id="flake-rule-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Flake rule
        </h2>

        <ul className="list-disc space-y-1.5 rounded-md border border-slate-200 bg-white py-3 pl-8 pr-4 text-sm leading-6 text-slate-700">
          <li>
            A pair is one commit + one environment. It is comparable after 2 or
            more pass/fail results. A retry inside one report counts as its own
            result.
          </li>
          <li>
            A pair conflicts when it has at least one pass and one failure.
          </li>
          <li>Suspected: 1 conflicting pair. Confirmed: 2 or more.</li>
          <li>
            Score ={' '}
            <code className="font-mono text-xs text-slate-900">
              conflicting pairs / comparable pairs
            </code>
            . Skipped tests are ignored.
          </li>
        </ul>
      </section>
    </div>
  )
}
