'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import { helpForPath } from '@/help'
import { HelpText, plainHelp } from './HelpText'

const WIDTH = 288

// Small "?" that explains one field or function. Out of the Tab order on purpose, so capture
// by keyboard stays as fast as before: F1 opens the same texts.
export function HelpTip({ label, text }: { label: string; text: string }) {
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    // Capture phase: Esc closes the tip, never the dialog or the document being edited.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      close()
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !box.current?.contains(t)) close()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [at])

  function toggle() {
    if (at) return setAt(null)
    const r = button.current!.getBoundingClientRect()
    const left = Math.max(8, Math.min(r.left - 12, window.innerWidth - WIDTH - 8))
    // Above the button when there is little room below.
    setAt(r.bottom > window.innerHeight - 180 ? { left, bottom: window.innerHeight - r.top + 6 } : { left, top: r.bottom + 6 })
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        tabIndex={-1}
        aria-label={`Ayuda: ${label}`}
        aria-expanded={at !== null}
        title={at ? undefined : plainHelp(text)}
        // Keeps the focus in the field being typed.
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggle()
        }}
        className="pointer-events-auto inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-blue-300 bg-blue-50 text-[10px] font-bold normal-case leading-none text-blue-700 hover:bg-blue-600 hover:text-white print:hidden"
      >
        ?
      </button>
      {at &&
        createPortal(
          <div
            ref={box}
            role="status"
            style={{ ...at, width: WIDTH }}
            className="fixed z-[70] rounded-md border border-blue-200 bg-white px-3 py-2 text-left text-sm font-normal normal-case tracking-normal text-gray-800 shadow-lg print:hidden"
          >
            <p className="mb-0.5 text-xs font-semibold text-blue-800">{label}</p>
            <HelpText text={text} />
          </div>,
          document.body,
        )}
    </>
  )
}

// Text registered in src/help for a label of the current screen.
export function useLabelHelp(label: string, text?: string): string | undefined {
  const pathname = usePathname()
  return text ?? helpForPath(pathname ?? '/')?.fields?.[label]
}
