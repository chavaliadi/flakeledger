import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { loginRequest } from '../api/auth'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/authContext'
import { getSafeRedirectPath } from '../auth/safeRedirect'

function readRedirectFromState(state: unknown): string {
  const from =
    typeof state === 'object' && state !== null && 'from' in state
      ? (state as { from?: unknown }).from
      : undefined
  return getSafeRedirectPath(from)
}

export function LoginPage() {
  const { user, isLoading, setSessionUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = readRedirectFromState(location.state)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: loginRequest,
    onSuccess: (signedInUser) => {
      setSessionUser(signedInUser)
      navigate(redirectTo, { replace: true })
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        if (error.fields) {
          setFieldErrors(error.fields)
          setFormError(null)
        } else {
          setFieldErrors({})
          setFormError(error.message)
        }
        return
      }
      setFieldErrors({})
      setFormError('Could not reach the server. Please try again.')
    },
  })

  if (!isLoading && user) {
    return <Navigate to={redirectTo} replace />
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFieldErrors({})
    setFormError(null)
    mutation.mutate({ email, password })
  }

  return (
    <section
      aria-labelledby="login-heading"
      className="mx-auto max-w-sm space-y-5"
    >
      <div className="space-y-1">
        <h1
          id="login-heading"
          className="text-xl font-semibold tracking-tight text-slate-900"
        >
          Log in
        </h1>
        <p className="text-sm text-slate-600">
          Sign in to manage FlakeLedger projects.
        </p>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit}
        className="space-y-4 rounded-md border border-slate-200 bg-white p-5"
      >
        {formError ? (
          <p
            role="alert"
            className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
          >
            {formError}
          </p>
        ) : null}

        <div className="space-y-1">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
          {fieldErrors.email ? (
            <p id="login-email-error" className="text-xs text-red-800">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? 'login-password-error' : undefined
            }
            className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
          {fieldErrors.password ? (
            <p id="login-password-error" className="text-xs text-red-800">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {mutation.isPending ? 'Logging in...' : 'Log in'}
        </button>
      </form>

      <p className="text-sm text-slate-600">
        Need an account?{' '}
        <Link
          to="/register"
          state={{ from: redirectTo }}
          className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Register
        </Link>
      </p>
    </section>
  )
}
