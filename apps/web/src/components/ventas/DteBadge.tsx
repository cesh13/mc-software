import { DTE_STATE_LABELS, type DteState } from '@accounting/shared'
import { cx } from '@/components/ui/button'
import { DTE_TONE } from './use-sales'

export function DteBadge({ state }: { state: string | null | undefined }) {
  if (!state) return null
  return <span className={cx('inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs no-underline', DTE_TONE[state as DteState])}>{DTE_STATE_LABELS[state as DteState]}</span>
}
