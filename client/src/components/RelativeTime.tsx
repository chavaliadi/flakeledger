import { formatExactDate, formatRelativeTime } from '../lib/format'

interface RelativeTimeProps {
  isoDate: string
  className?: string
}

export function RelativeTime({ isoDate, className }: RelativeTimeProps) {
  const exact = formatExactDate(isoDate)
  const relative = formatRelativeTime(isoDate)

  if (!relative) {
    return null
  }

  return (
    <time dateTime={isoDate} title={exact} className={className}>
      {relative}
    </time>
  )
}
