'use client'

import { useSyncExternalStore } from 'react'

// Whether the F1 help panel is open.
const listeners = new Set<() => void>()
let open = false

export function setHelpOpen(next: boolean): void {
  if (open === next) return
  open = next
  for (const l of listeners) l()
}

export const toggleHelp = (): void => setHelpOpen(!open)

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useHelpOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false)
}
