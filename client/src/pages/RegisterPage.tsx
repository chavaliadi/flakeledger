import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { registerRequest } from '../api/auth'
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

export function RegisterPage() {
  const { user, isLoading, setSessionUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = readRedirectFromState(location.state)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: registerRequest,
    onSuccess: (createdUser) => {
      setSessionUser(createdUser)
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
    mutation.mutate({ name, email, password })
  }

  return (
    <section
      aria-labelledby="register-heading"
      className="mx-auto max-w-sm space-y-5"
    >
      <div className="space-y-1">
        <h1
          id="register-heading"
          className="text-xl font-semibold tracking-tight text-slate-900"
        >
          Register
        </h1>
        <p className="text-sm text-slate-600">
          Create an account to start tracking flaky tests.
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
            htmlFor="register-name"
            className="block text-sm font-medium text-slate-800"
          >
            Name
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={
              fieldErrors.name ? 'register-name-error' : undefined
            }
            className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
          {fieldErrors.name ? (
            <p id="register-name-error" className="text-xs text-red-800">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="register-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? 'register-email-error' : undefined
            }
            className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
          {fieldErrors.email ? (
            <p id="register-email-error" className="text-xs text-red-800">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password
                ? 'register-password-error'
                : 'register-password-hint'
            }
            className="block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
          {fieldErrors.password ? (
            <p id="register-password-error" className="text-xs text-red-800">
              {fieldErrors.password}
            </p>
          ) : (
            <p id="register-password-hint" className="text-xs text-slate-500">
              At least 8 characters.
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {mutation.isPending ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="text-sm text-slate-600">
        Already have an account?{' '}
        <Link
          to="/login"
          state={{ from: redirectTo }}
          className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Log in
        </Link>
      </p>
    </section>
  )
}
