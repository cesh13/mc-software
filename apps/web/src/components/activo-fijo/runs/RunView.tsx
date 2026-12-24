'use client'

import { useState } from 'react'
import { periodLabel } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { Button } from '@/components/ui/button'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Dialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { runDoc } from '../export-docs'
import { FA_API, useFaMutation, useRun } from '../use-fixed-assets'

export function RunView({ id, onClose }: { id: string; onClose: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const query = useRun(id)
  const [voiding, setVoiding] = useState(false)
  const r = query.data
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">{empresa.name}</h1>
      <PageHeader
        title={r ? `Depreciación de ${periodLabel(r.period)}` : 'Depreciación'}
        subtitle={r ? [r.status === 'anulada' ? 'ANULADA' : null, `Fecha ${formatDate(r.date)}`, r.entryLabel && `Partida ${r.entryLabel}`].filter(Boolean).join(' · ') : empresa.name}
      />
      <div className="mb-3 flex flex-wrap items-end gap-3 print:hidden">
        <ActionToolbar
          shortcuts={!voiding}
          actions={{ anular: r?.canVoid && can('fa.run.void') ? () => setVoiding(true) : undefined, imprimir: openPrintPreview, cancelar: onClose }}
        />
        <ExportButtons doc={r ? () => runDoc(r) : null} />
      </div>
      {query.isLoading && <Loading />}
      {query.error != null && <Alert>{errorMessage(query.error)}</Alert>}
      {r && (
        <div className="flex flex-col gap-3">
          {r.voidReason && <Alert kind="warning">Anulada: {r.voidReason}</Alert>}
          {r.imported && <Alert kind="info">Viene del sistema anterior; se conserva como estaba.</Alert>}
          <Table aria-label="Depreciación por activo">
            <thead>
              <tr>
                <Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-24">Cuota</Th><Th className="w-32">Cta. de cargo</Th>
                <Th className="w-32">Cta. de abono</Th><Th className="w-20">C. costo</Th><Th className="w-28 text-right">Valor</Th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map((l) => (
                <tr key={l.assetId}>
                  <Td className="font-mono text-xs">{l.assetCode}</Td><Td>{l.assetName}{l.installments > 1 && <span className="text-xs text-gray-500"> · {l.installments} cuotas</span>}</Td>
                  <Td className="tabular-nums">{l.installmentNo}{l.lifeMonths ? ` de ${l.lifeMonths}` : ''}</Td>
                  <Td className="font-mono text-xs">{l.expenseAccountCode ?? ''}</Td><Td className="font-mono text-xs">{l.accumAccountCode ?? ''}</Td>
                  <Td className="font-mono text-xs">{l.costCenterCode ?? ''}</Td><MoneyTd value={l.amount} showZero />
                </tr>
              ))}
              <tr><Td colSpan={6} className="text-right font-semibold">Total</Td><MoneyTd value={r.total} bold showZero /></tr>
            </tbody>
          </Table>
        </div>
      )}
      {voiding && r && <VoidRunDialog id={id} label={periodLabel(r.period)} onClose={() => setVoiding(false)} />}
    </div>
  )
}

function VoidRunDialog({ id, label, onClose }: { id: string; label: string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const voidRun = useFaMutation(() => apiFetch(`${FA_API}/runs/${id}/void`, { json: { reason } }))
  async function submit() {
    try {
      await voidRun.mutateAsync(undefined)
      onClose()
    } catch {
      // Shown below.
    }
  }
  return (
    <Dialog open title={`Anular la depreciación de ${label}`} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cancelar (Esc)</Button>
        <Button variant="danger" disabled={voidRun.isPending || reason.trim().length < 5} onClick={() => void submit()}>Anular</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">Se anula también su partida contable. Después puede corregir los activos y generar el mes de nuevo.</p>
        <Field label="Motivo"><Input autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
        {voidRun.error != null && <Alert>{errorMessage(voidRun.error)}</Alert>}
      </div>
    </Dialog>
  )
}
