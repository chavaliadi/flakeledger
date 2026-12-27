import { useState } from 'react'

export interface RevealedApiKey {
  projectName: string
  apiKey: string
  action: 'created' | 'rotated'
}

interface ApiKeyPanelProps {
  revealedKey: RevealedApiKey
  onDismiss: () => void
}

export function ApiKeyPanel({ revealedKey, onDismiss }: ApiKeyPanelProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )

  async function handleCopyKey() {
    try {
      await navigator.clipboard.writeText(revealedKey.apiKey)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <section
      aria-label={`API key ${revealedKey.action}`}
      className="space-y-2.5 rounded-md border border-teal-300 bg-teal-50 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="wrap-anywhere text-sm font-semibold text-teal-900">
            API key {revealedKey.action} for {revealedKey.projectName}
          </p>
          <p className="text-xs text-teal-900">
            You won&apos;t be able to see this again.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded border border-teal-300 bg-white px-2 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100"
        >
          Dismiss
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="min-w-0 flex-1 select-all break-all rounded border border-teal-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
          {revealedKey.apiKey}
        </code>
        <button
          type="button"
          onClick={() => {
            void handleCopyKey()
          }}
          className="shrink-0 rounded bg-accent px-3 py-2 text-xs font-medium text-white hover:bg-accent-hover"
        >
          {copyState === 'copied' ? 'Copied' : 'Copy key'}
        </button>
      </div>

      {copyState === 'failed' ? (
        <p className="text-xs text-teal-900">
          Copy failed. Select the key above and copy it manually.
        </p>
      ) : null}
    </section>
  )
}
