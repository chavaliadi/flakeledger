import { shortCommit } from '../lib/format'

interface ShortCommitProps {
  commitSha: string
}

export function ShortCommit({ commitSha }: ShortCommitProps) {
  return (
    <code
      title={commitSha}
      className="font-mono text-xs text-slate-700"
    >
      {shortCommit(commitSha)}
    </code>
  )
}
