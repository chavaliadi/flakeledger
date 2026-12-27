import type { WindowDays } from '../api/tests'
import { VALID_DAYS } from '../lib/queryParams'

interface DayWindowToggleProps {
  days: WindowDays
  onChange: (days: WindowDays) => void
  className?: string
}

export function DayWindowToggle({
  days,
  onChange,
  className,
}: DayWindowToggleProps) {
  return (
    <div
      role="group"
      aria-label="Time window"
      className={
        className
          ? `inline-flex rounded border border-slate-300 bg-white p-0.5 ${className}`
          : 'inline-flex rounded border border-slate-300 bg-white p-0.5'
      }
    >
      {VALID_DAYS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={days === option}
          onClick={() => onChange(option)}
          className={`rounded px-2.5 py-1 text-xs font-medium ${
            days === option
              ? 'bg-accent text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          {option}d
        </button>
      ))}
    </div>
  )
}
