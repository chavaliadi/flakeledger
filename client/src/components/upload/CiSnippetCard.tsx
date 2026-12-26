import { useState } from 'react'

export function CiSnippetCard() {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )

  const origin = window.location.origin
  const snippet = `curl --fail-with-body -X POST \\
  "${origin}/api/ingest?externalId=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT&commitSha=$GITHUB_SHA&environment=node22-linux" \\
  -H "Authorization: Bearer $FLAKELEDGER_API_KEY" \\
  -H "Content-Type: application/xml" \\
  --data-binary @reports/junit.xml`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <section
      aria-labelledby="ci-upload-heading"
      className="space-y-3 rounded-md border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2
            id="ci-upload-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Upload from CI
          </h2>
          <p className="text-xs text-slate-600">
            Include the attempt number in{' '}
            <code className="font-mono text-slate-800">externalId</code>.
            Re-running the same commit is what reveals a flaky test.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void handleCopy()
          }}
          className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
        >
          {copyState === 'copied' ? 'Copied' : 'Copy command'}
        </button>
      </div>

      <pre className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-800">
        {snippet}
      </pre>

      {copyState === 'failed' ? (
        <p className="text-xs text-slate-600">
          Copy failed. Select the command above and copy it manually.
        </p>
      ) : null}
    </section>
  )
}
