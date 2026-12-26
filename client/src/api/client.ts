export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    fields?: Record<string, string>
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string>

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

type UnauthorizedHandler = () => void

let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler
}

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  rawBody?: string
  contentType?: string
  headers?: Record<string, string>
  signal?: AbortSignal
  skipAuthRedirect?: boolean
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { ...options.headers }
  let requestBody: string | undefined

  if (options.rawBody !== undefined) {
    if (options.contentType) {
      headers['Content-Type'] = options.contentType
    }
    requestBody = options.rawBody
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    requestBody = JSON.stringify(options.body)
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    signal: options.signal,
    body: requestBody,
  })

  if (response.status === 204) {
    return undefined as T
  }

  const isJson =
    response.headers.get('content-type')?.includes('application/json') ?? false
  const payload: unknown = isJson ? await response.json() : null

  if (!response.ok) {
    const errorInfo =
      typeof payload === 'object' && payload !== null
        ? (payload as ApiErrorPayload).error
        : undefined
    const apiError = new ApiError(
      response.status,
      errorInfo?.code ?? 'REQUEST_FAILED',
      errorInfo?.message ?? 'Request failed',
      errorInfo?.fields,
    )

    if (response.status === 401 && !options.skipAuthRedirect) {
      unauthorizedHandler?.()
    }

    throw apiError
  }

  return payload as T
}
