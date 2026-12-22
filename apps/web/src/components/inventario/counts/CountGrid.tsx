'use client'

import type { KeyboardEvent } from 'react'
import type { InvCountLine } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { cx } from '@/components/ui/button'
import { Input } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { formatQty } from '../format'

// Enter and the arrows move between the counted cells, as on paper: top to bottom.
function move(e: KeyboardEvent<HTMLInputElement>) {
  const step = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  const cells = [...document.querySelectorAll<HTMLInputElement>('input[data-count]')]
  const next = cells[cells.indexOf(e.currentTarget) + step]
  next?.focus()
  next?.select()
}

// `drafts` holds the text typed and not saved yet, by line id. With `blind`, the
// stock and the difference are hidden on screen and on the printed list.
export function CountGrid(p: {
  lines: InvCountLine[]; drafts: Record<string, string>; editable: boolean; blind: boolean
  onType: (id: string, text: string) => void
}) {
  const lots = p.lines.some((l) => l.lotNo)
  return (
    <Table aria-label="Productos a contar">
      <thead>
        <tr>
          <Th className="w-32">Código</Th><Th>Descripción</Th><Th className="w-20">Unidad</Th>
          {lots && <><Th className="w-24">Lote</Th><Th className="w-24">Vence</Th></>}
          {!p.blind && <Th className="w-24 text-right">Existencia</Th>}
          <Th className="w-28 text-right">Contado</Th>
          {!p.blind && <Th className="w-24 text-right">Diferencia</Th>}
        </tr>
      </thead>
      <tbody>
        {p.lines.map((l) => {
          const draft = p.drafts[l.id]
          const text = draft ?? formatQty(l.countedQty)
          const off = l.difference !== null && !/^-?0(\.0+)?$/.test(l.difference)
          return (
            <tr key={l.id}>
              <Td className="font-mono text-xs">{l.itemCode}</Td><Td>{l.itemName}</Td><Td className="text-xs">{l.unit}</Td>
              {lots && <><Td>{l.lotNo ?? ''}</Td><Td>{formatDate(l.expiresOn)}</Td></>}
              {!p.blind && <Td className="text-right tabular-nums">{formatQty(l.systemQty)}</Td>}
              <Td className="text-right tabular-nums">
                {p.editable && (
                  <Input data-count inputMode="decimal" className={cx('text-right tabular-nums print:hidden', draft !== undefined && '!border-amber-400')}
                    aria-label={`Contado ${l.itemCode}${l.lotNo ? ` lote ${l.lotNo}` : ''}`} value={text}
                    onChange={(e) => p.onType(l.id, e.target.value)} onKeyDown={move} />
                )}
                <span className={cx(p.editable && 'hidden print:inline')}>{text || (p.editable ? '__________' : 'Sin contar')}</span>
              </Td>
              {!p.blind && (
                <Td className={cx('text-right tabular-nums', off && 'font-semibold', off && l.difference!.startsWith('-') && 'text-red-700')}>
                  {draft !== undefined ? '…' : formatQty(l.difference)}
                </Td>
              )}
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
