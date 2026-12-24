'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { SALE_TYPE_LABELS, type CustomerTerms, type SaleDocument, type SaleTotals } from '@accounting/shared'
import { ApiError, apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { useDebounced } from '@/lib/use-debounced'
import { Alert, ConfirmDialog, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { ActionToolbar } from '@/components/ui/toolbar'
import { buildSale, newSale, type SaleForm } from './sale-form'
import { SaleHeader } from './SaleHeader'
import { blankSaleLine, SaleLines, type SaleDraftLine } from './SaleLines'
import { TotalsPanel } from './TotalsPanel'
import { AR, SALES, useSaleItems, useSeries, useWarehouses } from './use-sales'

// New invoice. The server calculates the totals shown here, the same it will save.
export function SaleEditor({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const series = useSeries(['C', 'F', 'E'])
  const warehouses = useWarehouses()
  const items = useSaleItems()
  const [form, setForm] = useState<SaleForm>(newSale)
  const [lines, setLines] = useState<SaleDraftLine[]>([blankSaleLine()])
  const [localError, setLocalError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  // One per document on screen: pressing Grabar twice does not sell twice.
  const clientRef = useRef(crypto.randomUUID())
  const set = (patch: Partial<SaleForm>) => setForm((cur) => ({ ...cur, ...patch }))
  const chosen = series.data?.find((s) => s.id === form.seriesId)
  const type = chosen?.type
  const partyId = form.customer.party?.id ?? null
  const terms = useApi<CustomerTerms & { balance: string }>(`${AR}/customers/${partyId}/terms`, {}, { enabled: !!partyId && can('ar.terms.view') })

  // With a single series or warehouse there is nothing to choose.
  useEffect(() => {
    if (!form.seriesId && series.data?.length) set({ seriesId: series.data[0]!.id })
    if (!form.warehouseId && warehouses.data?.length) set({ warehouseId: warehouses.data[0]!.id })
  }, [form.seriesId, form.warehouseId, series.data, warehouses.data])
  // The customer's usual terms are proposed, and can be changed.
  const usual = terms.data
  useEffect(() => {
    if (usual?.partyId === partyId && partyId) set({ creditDays: usual.creditDays ? String(usual.creditDays) : '', salespersonId: usual.salespersonId ?? '' })
  }, [usual, partyId])

  const body = useMemo(() => buildSale(form, type, lines), [form, type, lines])
  const settled = useDebounced(typeof body === 'string' ? null : body, 300)
  const [totals, setTotals] = useState<{ totals: SaleTotals | null; error: string | null }>({ totals: null, error: null })
  useEffect(() => {
    if (!settled) return setTotals({ totals: null, error: null })
    let live = true
    apiFetch<{ totals: SaleTotals }>(`${SALES}/documents/preview`, { json: settled })
      .then((r) => live && setTotals({ totals: r.totals, error: null }), (e) => live && setTotals({ totals: null, error: errorMessage(e) }))
    return () => {
      live = false
    }
  }, [settled])

  const save = useApiMutation((json: unknown) => apiFetch<SaleDocument>(`${SALES}/documents`, { json }))
  async function submit(acceptCreditWarning = false) {
    if (save.isPending) return
    if (typeof body === 'string') return setLocalError(body)
    setLocalError(null)
    setWarning(null)
    try {
      onSaved((await save.mutateAsync({ ...body, clientRef: clientRef.current, acceptCreditWarning })).id)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'credit_warning') {
        setWarning(errorMessage(e))
        save.reset()
      }
    }
  }

  const error = localError ?? (save.error != null ? errorMessage(save.error) : totals.error)
  return (
    <div>
      <PageHeader title={type ? `Nuevo documento: ${SALE_TYPE_LABELS[type]}` : 'Nuevo documento de venta'} subtitle={empresa.name} />
      <div className="mb-3"><ActionToolbar shortcuts={!warning} actions={{ grabar: save.isPending ? undefined : () => void submit(), cancelar: onClose }} /></div>
      {series.data && !series.data.length && <div className="mb-3"><Alert kind="info">Antes de facturar cree una serie en Facturación › Series.</Alert></div>}
      <div className="mb-3 grid gap-4 xl:grid-cols-[1fr_18rem]">
        <SaleHeader form={form} type={type} series={series.data ?? []} warehouses={warehouses.data ?? []} terms={terms.data} onChange={set} />
        {/* Beside the header on a wide screen; under the lines on a narrow one. */}
        <TotalsPanel className="hidden xl:block" type={type ?? 'C'} totals={totals.totals} />
      </div>
      <SaleLines lines={lines} items={items.data ?? []} type={type ?? 'C'} warehouseId={form.warehouseId} partyId={partyId} date={form.date} onChange={setLines} />
      <TotalsPanel className="ml-auto mt-3 max-w-xs xl:hidden" type={type ?? 'C'} totals={totals.totals} />
      <div className="mt-3 flex flex-col gap-2">
        <Field label="Observaciones"><Input value={form.notes} maxLength={500} onChange={(e) => set({ notes: e.target.value })} /></Field>
        {can('inv.stock.negative') && <Checkbox label="Permitir grabar aunque no haya existencia suficiente" checked={form.allowNegative} onChange={(e) => set({ allowNegative: e.target.checked })} />}
        {save.isPending && <Alert kind="info">Grabando y enviando a Hacienda…</Alert>}
        {error && !save.isPending && <Alert>{error}</Alert>}
      </div>
      <ConfirmDialog open={!!warning} title="Revise el crédito del cliente" message={`${warning ?? ''} ¿Desea facturar de todos modos?`} confirmLabel="Facturar"
        onConfirm={() => void submit(true)} onClose={() => setWarning(null)} />
    </div>
  )
}
