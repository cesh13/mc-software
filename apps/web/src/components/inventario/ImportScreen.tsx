'use client'

import { useState } from 'react'
import type { ImportResult } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { Button } from '@/components/ui/button'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { DateInput, dmyToIso } from '@/components/ui/date-input'
import { todayIso } from './format'
import { INV_API, useCatalog, useInvMutation } from './use-inventory'

type Kind = 'items' | 'opening'
// Expected columns, with an example of each.
const COLUMNS: Record<Kind, [string, string][]> = {
  items: [['Código', 'A-001'], ['Descripción', 'Resma de papel carta'], ['Grupo', 'PAP'], ['Unidad', 'RESMA'], ['Lotes (S/N)', 'N'], ['Servicio (S/N)', 'N']],
  opening: [['Código', 'A-001'], ['Bodega', 'B1'], ['Cantidad', '25'], ['Costo unitario', '3.75'], ['Lote', ''], ['Vence (dd/mm/aaaa)', '']],
}

const yes = (v?: string) => /^(s|si|sí|x|1|true)$/i.test((v ?? '').trim())
const cells = (text: string) => text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/\t|;/))

function rowsOf(kind: Kind, text: string) {
  return cells(text).map((c) => kind === 'items'
    ? { code: c[0] ?? '', name: c[1] ?? '', groupCode: c[2] || undefined, unit: c[3] || undefined, tracksLots: yes(c[4]), isService: yes(c[5]) }
    : { itemCode: c[0] ?? '', warehouseCode: c[1] ?? '', quantity: c[2] ?? '', unitCost: c[3] ?? '', lotNo: c[4] || undefined, expiresOn: c[5] ? dmyToIso(c[5]) || c[5] : undefined })
}

// Carga de productos e inventario inicial pegando filas desde Excel. Todo o nada.
export function ImportScreen() {
  const { empresa } = useEmpresa()
  const types = useCatalog('movement-types')
  const [kind, setKind] = useState<Kind>('items')
  const [text, setText] = useState('')
  const [typeId, setTypeId] = useState('')
  const [date, setDate] = useState(todayIso())
  const [result, setResult] = useState<ImportResult | null>(null)
  const run = useInvMutation((dryRun: boolean) => apiFetch<ImportResult>(`${INV_API}/imports/${kind}`, {
    json: kind === 'items' ? { rows: rowsOf(kind, text), dryRun } : { rows: rowsOf(kind, text), dryRun, typeId, date },
  }))
  const go = async (dryRun: boolean) => {
    setResult(null)
    try { setResult(await run.mutateAsync(dryRun)) } catch { /* shown below */ }
  }
  const count = cells(text).length
  return (
    <div className="max-w-4xl">
      <PageHeader title="Importar a inventario" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Qué importa">
          <Select value={kind} onChange={(e) => { setKind(e.target.value as Kind); setResult(null) }}>
            <option value="items">Productos</option>
            <option value="opening">Inventario inicial</option>
          </Select>
        </Field>
        {kind === 'opening' && (
          <>
            <Field label="Tipo de movimiento">
              <Select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                <option value="">Elija…</option>
                {(types.data ?? []).filter((t) => t.kind === 'inicial').map((t) => <option key={t.id} value={t.id}>{t.code} - {t.name}</option>)}
              </Select>
            </Field>
            <Field label="Fecha de corte"><DateInput value={date} onChange={setDate} /></Field>
          </>
        )}
      </div>
      <div className="mb-3">
        <p className="mb-1 text-sm text-gray-700">Ordene así las columnas en Excel:</p>
        <Table aria-label="Columnas esperadas" className="text-xs">
          <thead><tr>{COLUMNS[kind].map(([name]) => <Th key={name}>{name}</Th>)}</tr></thead>
          <tbody><tr>{COLUMNS[kind].map(([name, example]) => <Td key={name} className="text-gray-500">{example || '(opcional)'}</Td>)}</tr></tbody>
        </Table>
      </div>
      <Field label="Pegue aquí las filas, sin los encabezados">
        <textarea value={text} onChange={(e) => { setText(e.target.value); setResult(null) }} rows={14} spellCheck={false}
          className="w-full rounded-md border border-gray-300 p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
      </Field>
      <div className="mt-3 flex items-center gap-2">
        <Button disabled={!count || run.isPending} onClick={() => void go(true)}>Revisar ({count} filas)</Button>
        <Button variant="primary" disabled={!count || run.isPending || !result?.dryRun || result.problems.length > 0} onClick={() => void go(false)}>Importar</Button>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {run.error != null && <Alert>{errorMessage(run.error)}</Alert>}
        {result && result.problems.length > 0 && (
          <Alert>
            {result.problems.length} filas con problemas (no se importó nada):
            <ul className="mt-1 list-disc pl-5">{result.problems.slice(0, 50).map((p) => <li key={p.row}>Fila {p.row}: {p.message}</li>)}</ul>
          </Alert>
        )}
        {result?.dryRun && !result.problems.length && <Alert kind="info">{result.accepted} filas correctas. Presione Importar para grabarlas.</Alert>}
        {result && !result.dryRun && !result.problems.length && (
          <Alert kind="success">
            {kind === 'items' ? `Productos creados: ${result.created ?? 0}; actualizados: ${result.updated ?? 0}.` : `Se grabaron ${result.created ?? 0} movimientos de inventario inicial.`}
          </Alert>
        )}
      </div>
    </div>
  )
}
