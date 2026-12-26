import type { TestsSummaryCounts } from '../../api/tests'
import type { FlakinessStatus } from '../../types/flakiness'

interface SummaryItem {
  status: FlakinessStatus
  label: string
  getCount: (summary: TestsSummaryCounts) => number
  activeClass: string
}

const SUMMARY_ITEMS: readonly SummaryItem[] = [
  {
    status: 'confirmed',
    label: 'Confirmed',
    getCount: (s) => s.confirmed,
    activeClass: 'border-red-400 bg-red-50 text-red-900',
  },
  {
    status: 'suspected',
    label: 'Suspected',
    getCount: (s) => s.suspected,
    activeClass: 'border-amber-400 bg-amber-50 text-amber-900',
  },
  {
    status: 'consistent',
    label: 'Consistent',
    getCount: (s) => s.consistent,
    activeClass: 'border-teal-400 bg-teal-50 text-teal-900',
  },
  {
    status: 'insufficient-data',
    label: 'Insufficient data',
    getCount: (s) => s.insufficientData,
    activeClass: 'border-slate-400 bg-slate-100 text-slate-900',
  },
]

interface TestSummaryBarProps {
  summary: TestsSummaryCounts
  activeStatus?: FlakinessStatus
  onToggleStatus: (status: FlakinessStatus) => void
}

export function TestSummaryBar({
  summary,
  activeStatus,
  onToggleStatus,
}: TestSummaryBarProps) {
  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label="Filter tests by status"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {SUMMARY_ITEMS.map(({ status, label, getCount, activeClass }) => {
          const isSelected = activeStatus === status
          const count = getCount(summary)

          return (
            <button
              key={status}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggleStatus(status)}
              className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                isSelected
                  ? activeClass
                  : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span className="block text-xs font-medium text-slate-600">
                {label}
              </span>
              <span className="mt-0.5 block text-lg font-semibold tabular-nums">
                {count}
              </span>
            </button>
          )
        })}
      </div>

      <p className="text-xs text-slate-600">
        {summary.total} {summary.total === 1 ? 'test' : 'tests'} in window.{' '}
        {summary.quarantined} quarantined.
      </p>
    </div>
  )
}
