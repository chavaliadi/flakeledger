import { Link } from 'react-router'
import type { RankedTestSummary, WindowDays } from '../../api/tests'
import { formatSuite } from '../../lib/format'
import { RelativeTime } from '../RelativeTime'
import { StatusBadge } from '../StatusBadge'

function formatScore(test: RankedTestSummary): {
  primary: string
  detail: string | null
} {
  if (test.status === 'insufficient-data') {
    return { primary: 'Not enough runs', detail: null }
  }
  const percent = `${Math.round(test.score * 100)}%`
  const detail = `${test.conflictingPairs} of ${test.comparablePairs} ${
    test.comparablePairs === 1 ? 'pair conflicts' : 'pairs conflict'
  }`
  return { primary: percent, detail }
}

interface TestsTableProps {
  projectId: string
  days: WindowDays
  tests: readonly RankedTestSummary[]
}

export function TestsTable({ projectId, days, tests }: TestsTableProps) {
  function testLink(testId: string): string {
    return `/projects/${encodeURIComponent(projectId)}/tests/${encodeURIComponent(testId)}?days=${days}`
  }

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-md border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th scope="col" className="w-44 px-4 py-2.5">
                Status
              </th>
              <th scope="col" className="px-4 py-2.5">
                Test
              </th>
              <th scope="col" className="w-40 px-4 py-2.5">
                Flake score
              </th>
              <th scope="col" className="w-32 px-4 py-2.5 text-right">
                Last run
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {tests.map((test) => {
              const score = formatScore(test)
              return (
                <tr key={test.testId} className="align-top hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={test.status} />
                      {test.quarantine ? (
                        <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          Quarantined
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="min-w-0 px-4 py-3">
                    <Link
                      to={testLink(test.testId)}
                      className="wrap-anywhere rounded font-mono text-xs font-medium text-slate-900 hover:text-accent hover:underline hover:underline-offset-4"
                    >
                      {test.name}
                    </Link>
                    <p className="mt-0.5 wrap-anywhere text-xs text-slate-500">
                      {formatSuite(test.suite)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium tabular-nums text-slate-900">
                      {score.primary}
                    </p>
                    {score.detail ? (
                      <p className="text-slate-500">{score.detail}</p>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-slate-600">
                    <RelativeTime isoDate={test.lastRanAt} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked rows */}
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white md:hidden">
        {tests.map((test) => {
          const score = formatScore(test)
          return (
            <li key={test.testId} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={test.status} />
                  {test.quarantine ? (
                    <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                      Quarantined
                    </span>
                  ) : null}
                </div>
                <span className="text-xs text-slate-500">
                  <RelativeTime isoDate={test.lastRanAt} />
                </span>
              </div>

              <div className="min-w-0">
                <Link
                  to={testLink(test.testId)}
                  className="wrap-anywhere rounded font-mono text-xs font-medium text-slate-900 hover:text-accent hover:underline hover:underline-offset-4"
                >
                  {test.name}
                </Link>
                <p className="mt-0.5 wrap-anywhere text-xs text-slate-500">
                  {formatSuite(test.suite)}
                </p>
              </div>

              <p className="text-xs text-slate-600">
                <span className="font-medium tabular-nums text-slate-900">
                  {score.primary}
                </span>
                {score.detail ? ` — ${score.detail}` : ''}
              </p>
            </li>
          )
        })}
      </ul>
    </>
  )
}
