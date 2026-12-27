import type { TestPairDetail } from '../../api/tests'
import { ShortCommit } from '../ShortCommit'

function pairOutcomeLabel(pair: TestPairDetail): {
  label: string
  className: string
} {
  if (pair.isConflicting) {
    return {
      label: 'Conflict',
      className: 'border-red-300 bg-red-50 text-red-900',
    }
  }
  if (pair.passed + pair.failed < 2) {
    return {
      label: 'Not enough runs',
      className: 'border-slate-300 bg-slate-100 text-slate-700',
    }
  }
  return {
    label: 'Consistent',
    className: 'border-teal-300 bg-teal-50 text-teal-900',
  }
}

interface TestPairsTableProps {
  pairs: readonly TestPairDetail[]
}

export function TestPairsTable({ pairs }: TestPairsTableProps) {
  // Show conflicting pairs first, then keep newest-first order from the API.
  const ordered = [...pairs].sort((a, b) => {
    if (a.isConflicting !== b.isConflicting) {
      return a.isConflicting ? -1 : 1
    }
    return Date.parse(b.lastRanAt) - Date.parse(a.lastRanAt)
  })

  return (
    <section aria-labelledby="pairs-heading" className="space-y-2">
      <h2 id="pairs-heading" className="text-sm font-semibold text-slate-900">
        Commit and environment pairs
      </h2>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-md border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th scope="col" className="w-24 px-4 py-2.5">
                Commit
              </th>
              <th scope="col" className="px-4 py-2.5">
                Environment
              </th>
              <th scope="col" className="w-20 px-4 py-2.5">
                Passed
              </th>
              <th scope="col" className="w-20 px-4 py-2.5">
                Failed
              </th>
              <th scope="col" className="w-20 px-4 py-2.5">
                Skipped
              </th>
              <th scope="col" className="w-40 px-4 py-2.5 text-right">
                Result
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {ordered.map((pair) => {
              const outcome = pairOutcomeLabel(pair)
              return (
                <tr key={`${pair.commitSha}-${pair.environment}`} className="align-top">
                  <td className="px-4 py-2.5">
                    <ShortCommit commitSha={pair.commitSha} />
                  </td>
                  <td className="wrap-anywhere px-4 py-2.5 font-mono text-xs text-slate-700">
                    {pair.environment}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-xs font-medium text-teal-800">
                    {pair.passed}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-xs font-medium text-red-800">
                    {pair.failed}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-xs text-slate-600">
                    {pair.skipped}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span
                      className={`inline-flex whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${outcome.className}`}
                    >
                      {outcome.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked rows */}
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white md:hidden">
        {ordered.map((pair) => {
          const outcome = pairOutcomeLabel(pair)
          return (
            <li
              key={`${pair.commitSha}-${pair.environment}`}
              className="space-y-1.5 px-4 py-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <ShortCommit commitSha={pair.commitSha} />
                  <code className="min-w-0 wrap-anywhere font-mono text-slate-700">
                    {pair.environment}
                  </code>
                </div>
                <span
                  className={`inline-flex shrink-0 rounded border px-2 py-0.5 font-medium ${outcome.className}`}
                >
                  {outcome.label}
                </span>
              </div>
              <p className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                <span className="font-medium text-teal-800">
                  {pair.passed} passed
                </span>
                <span className="font-medium text-red-800">
                  {pair.failed} failed
                </span>
                <span className="text-slate-600">{pair.skipped} skipped</span>
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
