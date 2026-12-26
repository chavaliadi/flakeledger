const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

const relativeFormatter = new Intl.RelativeTimeFormat(undefined, {
  numeric: 'auto',
})

const exactFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const shortDateFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})

export function formatExactDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return exactFormatter.format(date)
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return shortDateFormatter.format(date)
}

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  const diffMs = date.getTime() - Date.now()
  const absMs = Math.abs(diffMs)

  if (absMs < MINUTE_MS) {
    return 'just now'
  }
  if (absMs < HOUR_MS) {
    return relativeFormatter.format(Math.round(diffMs / MINUTE_MS), 'minute')
  }
  if (absMs < DAY_MS) {
    return relativeFormatter.format(Math.round(diffMs / HOUR_MS), 'hour')
  }
  if (absMs < 30 * DAY_MS) {
    return relativeFormatter.format(Math.round(diffMs / DAY_MS), 'day')
  }
  return shortDateFormatter.format(date)
}

export function shortCommit(commitSha: string): string {
  return commitSha.slice(0, 7)
}

export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${durationMs}ms`
  }
  return `${(durationMs / 1000).toFixed(durationMs < 10_000 ? 2 : 1)}s`
}

export function formatSuite(suite: string): string {
  return suite.length > 0 ? suite : 'No suite'
}
