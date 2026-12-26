import { Link } from 'react-router'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <section aria-labelledby="not-found-heading" className="space-y-3">
      <h1
        id="not-found-heading"
        className="text-xl font-semibold tracking-tight text-slate-900"
      >
        Page not found
      </h1>
      <p className="text-sm text-slate-700">
        The page you requested does not exist.
      </p>
      <p className="text-sm">
        <Link
          to="/"
          className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
        >
          Back to home
        </Link>
      </p>
    </section>
  )
}
