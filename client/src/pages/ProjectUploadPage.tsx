import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/client'
import { type IngestResponse, uploadReportRequest } from '../api/ingest'
import { queryKeys } from '../api/queryKeys'
import { TextField } from '../components/TextField'
import { useCurrentProject } from '../components/projects/projectContext'
import { CiSnippetCard } from '../components/upload/CiSnippetCard'
import { UploadResultPanel } from '../components/upload/UploadResultPanel'
import { useDocumentTitle } from '../lib/useDocumentTitle'

const MAX_XML_BYTES = 5 * 1024 * 1024

export function ProjectUploadPage() {
  const project = useCurrentProject()
  useDocumentTitle(`Upload - ${project.name}`)

  const queryClient = useQueryClient()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [externalId, setExternalId] = useState('')
  const [commitSha, setCommitSha] = useState('')
  const [environment, setEnvironment] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<IngestResponse | null>(null)

  const uploadMutation = useMutation({
    mutationFn: uploadReportRequest,
    onSuccess: (response) => {
      // Clear the API key immediately after a successful upload so it does not linger in state.
      setApiKey('')
      setFieldErrors({})
      setFormError(null)
      setResult(response)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.runs.allForProject(project.id),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tests.allForProject(project.id),
      })
    },
    onError: (err) => {
      setResult(null)
      if (err instanceof ApiError) {
        if (err.code === 'API_KEY_PROJECT_MISMATCH') {
          setFieldErrors({ apiKey: err.message })
          setFormError(null)
        } else if (err.fields) {
          setFieldErrors(err.fields)
          setFormError(null)
        } else {
          setFieldErrors({})
          setFormError(err.message)
        }
        return
      }
      setFieldErrors({})
      setFormError('Could not upload the report. Please try again.')
    },
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFieldErrors({})
    setFormError(null)
    setResult(null)

    const localErrors: Record<string, string> = {}
    if (!selectedFile) {
      localErrors.file = 'Choose a JUnit XML report file.'
    } else if (selectedFile.size > MAX_XML_BYTES) {
      localErrors.file = 'Report file exceeds the 5 MB limit.'
    }
    if (apiKey.trim().length === 0) {
      localErrors.apiKey = 'Project API key is required.'
    }

    if (Object.keys(localErrors).length > 0 || !selectedFile) {
      setFieldErrors(localErrors)
      return
    }

    const xml = await selectedFile.text()
    uploadMutation.mutate({
      projectId: project.id,
      xml,
      apiKey: apiKey.trim(),
      externalId,
      commitSha,
      environment,
    })
  }

  return (
    <div className="space-y-6">
      {result ? (
        <UploadResultPanel projectId={project.id} result={result} />
      ) : null}

      <section aria-labelledby="upload-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="upload-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Upload JUnit report
          </h2>
          <p className="text-xs text-slate-600">
            Send a report up to 5 MB using a project API key. The key is only
            kept in memory for this request and cleared on success.
          </p>
        </div>

        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event)
          }}
          className="space-y-4 rounded-md border border-slate-200 bg-white p-4"
        >
          {formError ? (
            <p
              role="alert"
              className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {formError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="upload-file"
                className="block text-xs font-medium text-slate-800"
              >
                JUnit XML file
              </label>
              <input
                id="upload-file"
                type="file"
                accept=".xml,application/xml,text/xml"
                onChange={(event) => {
                  const nextFile = event.target.files?.[0] ?? null
                  setSelectedFile(nextFile)
                  if (nextFile && nextFile.size > MAX_XML_BYTES) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      file: 'Report file exceeds the 5 MB limit.',
                    }))
                  } else {
                    setFieldErrors((prev) => {
                      const copy = { ...prev }
                      delete copy.file
                      return copy
                    })
                  }
                }}
                aria-invalid={Boolean(fieldErrors.file)}
                aria-describedby={
                  fieldErrors.file ? 'upload-file-error' : undefined
                }
                className="block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-slate-800"
              />
              {fieldErrors.file ? (
                <p id="upload-file-error" className="text-xs text-red-800">
                  {fieldErrors.file}
                </p>
              ) : null}
            </div>

            <TextField
              id="upload-api-key"
              type="password"
              label="Project API key"
              autoComplete="off"
              value={apiKey}
              onChange={setApiKey}
              placeholder="flk_..."
              error={fieldErrors.apiKey}
              size="sm"
              monospace
            />

            <TextField
              id="upload-external-id"
              type="text"
              label="Run ID"
              value={externalId}
              onChange={setExternalId}
              placeholder="e.g. build-123-1"
              error={fieldErrors.externalId}
              size="sm"
              monospace
            />

            <TextField
              id="upload-environment"
              type="text"
              label="Environment"
              value={environment}
              onChange={setEnvironment}
              placeholder="e.g. node22-linux"
              error={fieldErrors.environment}
              size="sm"
              monospace
            />

            <TextField
              id="upload-commit"
              type="text"
              label="Commit SHA (40 hex characters)"
              value={commitSha}
              onChange={setCommitSha}
              placeholder="40-character commit SHA"
              error={fieldErrors.commitSha}
              size="sm"
              monospace
              className="sm:col-span-2"
            />
          </div>

          <button
            type="submit"
            disabled={uploadMutation.isPending}
            className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploadMutation.isPending ? 'Uploading...' : 'Upload report'}
          </button>
        </form>
      </section>

      <CiSnippetCard />
    </div>
  )
}
