'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Party } from '@accounting/shared'
import { useDebounced } from '@/lib/use-debounced'
import { inputClass } from '@/components/ui/form'
import { cx } from '@/components/ui/button'
import { useParties, usePartySearch } from './use-parties'

// `text` is what the field shows. Text without a party is an unresolved supplier:
// the caller must not save it silently.
export type SupplierValue = { text: string; party: Party | null }
export const noSupplier: SupplierValue = { text: '', party: null }

type Role = 'supplier' | 'customer'
const NOUN: Record<Role | 'any', string> = { supplier: 'proveedor', customer: 'cliente', any: 'cliente o proveedor' }

export const CustomerPicker = (p: PickerProps) => <SupplierPicker {...p} role="customer" />

type PickerProps = {
  value: SupplierValue; onChange: (v: SupplierValue) => void; role?: Role | 'any'; disabled?: boolean; autoFocus?: boolean; placeholder?: string
}

// Supplier (or customer) lookup by code, name, NRC or NIT, with the keys of AccountPicker:
// arrows and Enter pick, Esc closes the list, leaving the field picks an exact code.
export function SupplierPicker({ value, onChange, role = 'supplier', disabled, autoFocus, placeholder }: PickerProps) {
  const filterOf = (text: string) => ({ q: text || undefined, role: role === 'any' ? undefined : role, limit: 20 })
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const latest = useRef(value.text)
  latest.current = value.text
  const search = usePartySearch()
  const typed = value.text.trim()
  const q = useDebounced(typed)
  const list = useParties(filterOf(value.party ? '' : q), open)
  // Rows of an older text must not be pickable with Enter.
  const settled = q === typed && !list.isPlaceholderData
  const matches = open ? list.data?.items ?? [] : []

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, listId])

  function pick(party: Party) {
    setOpen(false)
    onChange({ text: party.code, party })
  }

  async function resolveExact() {
    setOpen(false)
    if (!typed || value.party) return
    try {
      const code = typed.toLowerCase()
      const hit = (await search(filterOf(typed))).items.find((p) => p.code.toLowerCase() === code)
      if (hit && latest.current.trim() === typed) pick(hit)
    } catch {
      // The text stays unresolved and the hint below asks to pick one.
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return setOpen(true)
      const last = Math.max(matches.length - 1, 0)
      setActive((i) => Math.min(Math.max(i + (e.key === 'ArrowDown' ? 1 : -1), 0), last))
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      const hit = settled ? matches[active] : undefined
      if (hit) pick(hit)
      else void resolveExact()
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.nativeEvent.stopImmediatePropagation()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        role="combobox"
        aria-label={NOUN[role].charAt(0).toUpperCase() + NOUN[role].slice(1)}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        className={inputClass}
        value={value.text}
        autoComplete="off"
        placeholder={placeholder ?? 'Código, nombre, NRC o NIT'}
        onChange={(e) => {
          setActive(0)
          setOpen(true)
          onChange({ text: e.target.value, party: null })
        }}
        onKeyDown={onKeyDown}
        onBlur={() => void resolveExact()}
      />
      <p className={cx('mt-0.5 min-h-[1rem] truncate text-xs', !value.party && typed && !open ? 'text-red-700' : 'text-gray-600')}>
        {value.party ? value.party.name : typed && !open ? `Elija un ${NOUN[role]} de la lista.` : ''}
      </p>
      {open && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 z-20 mt-0.5 max-h-56 overflow-auto rounded-md border border-gray-300 bg-white py-1 text-sm shadow-lg">
          {matches.length === 0 && <li className="px-2.5 py-1.5 text-gray-500">{list.isFetching || !settled ? 'Buscando…' : 'Sin coincidencias'}</li>}
          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={cx('flex cursor-pointer gap-3 px-2.5 py-1', i === active && 'bg-blue-100')}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(p)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="w-24 shrink-0 truncate font-mono text-xs leading-5">{p.code}</span>
              <span className="grow truncate">{p.name}</span>
              <span className="shrink-0 text-xs leading-5 text-gray-500">{p.nrc ?? p.nit ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
