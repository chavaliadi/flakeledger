import type { FlakinessStatus } from '../types/flakiness'

interface StatusStyle {
  label: string
  className: string
  dotClassName: string
}

const STATUS_STYLES: Record<FlakinessStatus, StatusStyle> = {
  'insufficient-data': {
    label: 'Insufficient data',
    className: 'border-slate-300 bg-slate-100 text-slate-700',
    dotClassName: 'border border-slate-500 bg-transparent',
  },
  consistent: {
    label: 'Consistent',
    className: 'border-teal-300 bg-teal-50 text-teal-900',
    dotClassName: 'bg-teal-700',
  },
  suspected: {
    label: 'Suspected',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
    dotClassName: 'bg-amber-700',
  },
  confirmed: {
    label: 'Confirmed',
    className: 'border-red-300 bg-red-50 text-red-900',
    dotClassName: 'bg-red-700',
  },
}

interface StatusBadgeProps {
  status: FlakinessStatus
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { label, className, dotClassName } = STATUS_STYLES[status]

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClassName}`}
      />
      {label}
    </span>
  )
}
