import { type KeyboardEvent, useRef, useState } from 'react'
import type { TestHistoryEntry } from '../../api/tests'
import { formatExactDate, shortCommit } from '../../lib/format'

type ResultStatus = TestHistoryEntry['status']

function ResultGlyph({ status }: { status: ResultStatus }) {
  if (status === 'passed') {
    return (
      <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
        <circle cx="6" cy="6" r="5" fill="#0f766e" />
      </svg>
    )
  }
  if (status === 'failed') {
    return (
      <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
        <rect x="1" y="1" width="10" height="10" rx="1.5" fill="#b91c1c" />
      </svg>
    )
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0">
      <polygon
        points="6,1 11,6 6,11 1,6"
        fill="#f8fafc"
        stroke="#64748b"
        strokeWidth="1.5"
      />
    </svg>
  )
}

function capitalizeStatus(status: ResultStatus): string {
  if (status === 'passed') return 'Passed'
  if (status === 'failed') return 'Failed'
  return 'Skipped'
}

interface ResultTimelineProps {
  history: readonly TestHistoryEntry[]
}

export function ResultTimeline({ history }: ResultTimelineProps) {
  // API returns newest first; display oldest to newest left-to-right.
  const chronological = [...history].reverse()
  const lastIndex = Math.max(0, chronological.length - 1)

  // Roving tabindex keeps the timeline as one Tab stop, starting on the newest mark.
  const [rovingIndex, setRovingIndex] = useState(lastIndex)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])

  const safeRovingIndex = Math.min(rovingIndex, lastIndex)

  let passedCount = 0
  let failedCount = 0
  let skippedCount = 0
  for (const entry of chronological) {
    if (entry.status === 'passed') passedCount += 1
    else if (entry.status === 'failed') failedCount += 1
    else skippedCount += 1
  }

  const activeEntry =
    activeIndex !== null ? chronological[activeIndex] ?? null : null

  function moveFocusTo(targetIndex: number) {
    const clamped = Math.max(0, Math.min(lastIndex, targetIndex))
    setRovingIndex(clamped)
    setActiveIndex(clamped)
    buttonRefs.current[clamped]?.focus()
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      moveFocusTo(index - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      moveFocusTo(index + 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      moveFocusTo(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      moveFocusTo(lastIndex)
    }
  }

  return (
    <section
      aria-labelledby="timeline-heading"
      className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="timeline-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Recent results timeline
        </h2>

        <ul
          aria-label="Timeline legend"
          className="flex flex-wrap items-center gap-3 text-xs text-slate-600"
        >
          <li className="inline-flex items-center gap-1.5">
            <ResultGlyph status="passed" />
            Passed ({passedCount})
          </li>
          <li className="inline-flex items-center gap-1.5">
            <ResultGlyph status="failed" />
            Failed ({failedCount})
          </li>
          <li className="inline-flex items-center gap-1.5">
            <ResultGlyph status="skipped" />
            Skipped ({skippedCount})
          </li>
        </ul>
      </div>

      <p className="sr-only">
        Timeline of {chronological.length} results ordered from oldest to
        newest: {passedCount} passed, {failedCount} failed, {skippedCount}{' '}
        skipped. Use Left and Right arrow keys to move between results, and Home
        or End to jump to the oldest or newest result.
      </p>

      <div
        role="toolbar"
        aria-label="Results from oldest to newest"
        className="flex flex-wrap items-center gap-1.5"
      >
        {chronological.map((entry, index) => {
          const statusLabel = capitalizeStatus(entry.status)
          const commitShort = shortCommit(entry.commitSha)
          const exactTime = formatExactDate(entry.ranAt)
          const label = `${statusLabel}, commit ${commitShort}, ${entry.environment}, ${exactTime}`

          return (
            <button
              key={`${entry.runId}-${index}`}
              ref={(el) => {
                buttonRefs.current[index] = el
              }}
              type="button"
              tabIndex={index === safeRovingIndex ? 0 : -1}
              aria-label={label}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => {
                setRovingIndex(index)
                setActiveIndex(index)
              }}
              onBlur={() => setActiveIndex(null)}
              className="flex h-6 w-6 items-center justify-center rounded border border-transparent hover:border-slate-300 hover:bg-slate-50 focus-visible:border-accent"
            >
              <ResultGlyph status={entry.status} />
            </button>
          )
        })}
      </div>

      <p
        aria-live="polite"
        className="min-h-5 wrap-anywhere rounded bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
      >
        {activeEntry ? (
          <>
            <span className="font-medium text-slate-900">
              {capitalizeStatus(activeEntry.status)}
            </span>{' '}
            on{' '}
            <code className="font-mono">{shortCommit(activeEntry.commitSha)}</code>{' '}
            in <code className="font-mono">{activeEntry.environment}</code> at{' '}
            {formatExactDate(activeEntry.ranAt)}
          </>
        ) : (
          <span className="text-slate-500">
            Hover or focus a mark to inspect its commit, environment, and time.
          </span>
        )}
      </p>
    </section>
  )
}
