interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'email' | 'password'
  name?: string
  autoComplete?: string
  required?: boolean
  placeholder?: string
  error?: string
  hint?: string
  size?: 'sm' | 'md'
  monospace?: boolean
  className?: string
}

export function TextField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  name,
  autoComplete,
  required,
  placeholder,
  error,
  hint,
  size = 'md',
  monospace = false,
  className,
}: TextFieldProps) {
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy = error ? errorId : hint ? hintId : undefined

  const labelSizeClass = size === 'sm' ? 'text-xs' : 'text-sm'
  const inputPaddingClass = size === 'sm' ? 'py-1.5' : 'py-2'
  const fontClass = monospace ? ' font-mono' : ''

  return (
    <div className={className ? `space-y-1 ${className}` : 'space-y-1'}>
      <label
        htmlFor={id}
        className={`block ${labelSizeClass} font-medium text-slate-800`}
      >
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`block w-full rounded border border-slate-300 bg-white px-3 ${inputPaddingClass}${fontClass} text-sm text-slate-900`}
      />
      {error ? (
        <p id={errorId} className="text-xs text-red-800">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
