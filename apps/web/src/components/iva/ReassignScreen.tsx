'use client'

import { useState } from 'react'
import { TAX_BOOK_LABELS, periodLabel, type TaxReassignResult } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { SupplierPicker, noSupplier } from '@/components/terceros/SupplierPicker'
import { Button } from '@/components/ui/button'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { TAX_API, useTaxMutation } from './use-tax'

const STATUS = { cambia: 'Se cambia', cerrado: 'No cambia: mes cerrado', otro_modulo: 'No cambia: cámbielo en su módulo' } as const

// "Cambiar el No. de Registro de un Cliente / Proveedor" and "Cambiar el NIT en Renta".
export function ReassignScreen() {
  const { empresa } = useEmpresa()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState(noSupplier)
  const [result, setResult] = useState<TaxReassignResult | null>(null)
  const run = useTaxMutation((dryRun: boolean) =>
    apiFetch<TaxReassignResult>(`${TAX_API}/entries/reassign`, { json: { from, partyId: to.party?.id, dryRun } }))
  const change = () => { setResult(null); run.reset() }
  const go = async (dryRun: boolean) => {
    try { setResult(await run.mutateAsync(dryRun)) } catch { setResult(null) }
  }
  const ready = from.trim().length >= 3 && !!to.party && !run.isPending
  return (
    <div className="max-w-3xl">
      <PageHeader title="Cambiar número de registro" subtitle={empresa.name} />
      <p className="mb-3 text-sm text-gray-700">Corrige los documentos que se grabaron con un NRC, NIT o DUI equivocado. Primero muestra qué va a cambiar.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Número que tienen los documentos">
          <Input value={from} maxLength={25} placeholder="NRC, NIT o DUI" onChange={(e) => { setFrom(e.target.value); change() }} />
        </Field>
        <Field label="Cliente o proveedor correcto">
          <SupplierPicker role="any" value={to} onChange={(v) => { setTo(v); change() }} />
        </Field>
      </div>
      <div className="my-3 flex gap-2">
        <Button disabled={!ready} onClick={() => void go(true)}>Ver qué cambia</Button>
        <Button variant="primary" disabled={!ready || !result?.dryRun || !result.changed} onClick={() => void go(false)}>Cambiar{result?.dryRun ? ` ${result.changed} documentos` : ''}</Button>
      </div>
      {run.error != null && <Alert>{errorMessage(run.error)}</Alert>}
      {result && (
        <div className="flex flex-col gap-3">
          <Alert kind={result.dryRun ? 'info' : 'success'}>
            {result.dryRun ? `${result.changed} documentos pasarían a ${result.to}.` : `Se cambiaron ${result.changed} documentos a ${result.to}.`}
          </Alert>
          <Table aria-label="Documentos por mes">
            <thead><tr><Th>Mes</Th><Th>Libro</Th><Th className="w-28 text-right">Documentos</Th><Th>Resultado</Th></tr></thead>
            <tbody>
              {result.periods.map((p) => (
                <tr key={`${p.period}${p.book}${p.status}`}>
                  <Td>{periodLabel(p.period)}</Td><Td>{TAX_BOOK_LABELS[p.book]}</Td><Td className="text-right tabular-nums">{p.count}</Td>
                  <Td>{result.dryRun || p.status !== 'cambia' ? STATUS[p.status] : 'Cambiado'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  )
}
