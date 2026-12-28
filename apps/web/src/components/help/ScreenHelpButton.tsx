'use client'

import { usePathname } from 'next/navigation'
import { helpForPath } from '@/help'
import { toggleHelp } from './help-store'

// "?" beside a screen title: opens the help of that screen.
export function ScreenHelpButton() {
  const pathname = usePathname()
  if (!helpForPath(pathname ?? '/')) return null
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label="Ayuda de esta pantalla"
      title="Ayuda de esta pantalla (F1)"
      onClick={toggleHelp}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-blue-300 bg-blue-50 text-sm font-bold text-blue-700 hover:bg-blue-600 hover:text-white print:hidden"
    >
      ?
    </button>
  )
}
