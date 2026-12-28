import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { HelpTip, useLabelHelp } from '@/components/help/HelpTip'
import { cx } from './button'

export const inputClass =
  'w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ' +
  'disabled:bg-gray-100 disabled:text-gray-500 read-only:bg-gray-50'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cx(inputClass, className)} {...props} />
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return <select ref={ref} className={cx(inputClass, className)} {...props} />
  },
)

// `help` puts a "?" beside the label. Without it, the text comes from src/help by screen and label.
export function Field({
  label,
  children,
  className,
  hint,
  help,
}: {
  label: string
  children: ReactNode
  className?: string
  hint?: string
  help?: string
}) {
  const text = useLabelHelp(label, help)
  return (
    <div className={cx('relative text-sm', className)}>
      <label className="flex flex-col gap-1">
        <span className={cx('text-xs font-medium uppercase tracking-wide text-gray-500', !!text && 'pr-5')}>{label}</span>
        {children}
        {hint && <span className="text-xs text-gray-400">{hint}</span>}
      </label>
      {text && (
        // Outside the <label>, so a click on the label still goes to the field. The hidden copy
        // of the label leaves the "?" right after its text.
        <span className="pointer-events-none absolute left-0 top-0 flex max-w-full items-start gap-1 text-xs font-medium uppercase tracking-wide">
          <span aria-hidden className="invisible">{label}</span>
          <HelpTip label={label} text={text} />
        </span>
      )}
    </div>
  )
}

export function Checkbox({
  label,
  help,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; help?: string }) {
  const text = useLabelHelp(label, help)
  const box = (
    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
      <input type="checkbox" className="h-4 w-4 rounded border-gray-300" {...props} />
      {label}
    </label>
  )
  if (!text) return box
  return (
    <span className="inline-flex items-center gap-1.5">
      {box}
      <HelpTip label={label} text={text} />
    </span>
  )
}
