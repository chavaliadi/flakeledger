const DEFAULT_REDIRECT = '/projects'
const AUTH_PATHS = new Set(['/login', '/register'])

export function readRedirectFromState(state: unknown): string {
  const from =
    typeof state === 'object' && state !== null && 'from' in state
      ? (state as { from?: unknown }).from
      : undefined
  return getSafeRedirectPath(from)
}

export function getSafeRedirectPath(candidate: unknown): string {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return DEFAULT_REDIRECT
  }

  // Require a single leading slash so protocol-relative (//) and external URLs are rejected.
  if (
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.startsWith('/\\')
  ) {
    return DEFAULT_REDIRECT
  }

  try {
    const parsed = new URL(candidate, window.location.origin)
    if (parsed.origin !== window.location.origin) {
      return DEFAULT_REDIRECT
    }
    if (AUTH_PATHS.has(parsed.pathname)) {
      return DEFAULT_REDIRECT
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return DEFAULT_REDIRECT
  }
}
