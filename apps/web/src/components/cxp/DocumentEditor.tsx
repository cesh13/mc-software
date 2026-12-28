'use client'

import { useState } from 'react'
import { isZeroMoney, type ApDocument } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { CounterpartGrid } from '@/components/modulo/CounterpartGrid'
import { SectionTitle } from '@/components/modulo/detail'
import { useModuleEnabled, useModuleMutation } from '@/components/modulo/use-module'
import { SupplierPicker } from '@/components/terceros/SupplierPicker'
import { Button, cx } from '@/components/ui/button'
import { DateInput, PeriodInput } from '@/components/ui/date-input'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { MoneyInput } from '@/components/ui/money-input'
import { ActionToolbar } from '@/components/ui/toolbar'
import { DteButton } from './DteButton'
import { StockGrid } from './StockGrid'
import { AP_DOCS } from './use-ap'
import { usePurchaseDraft, type AmountKey } from './use-purchase-draft'

const AMOUNTS: { key: AmountKey; label: string }[] = [
  { key: 'taxable', label: 'Gravado' }, { key: 'exempt', label: 'Exento y no sujeto' }, { key: 'vat', label: 'IVA' },
  { key: 'vatWithheld', label: 'IVA retenido (-)' }, { key: 'vatPerceived', label: 'IVA percibido (+)' }, { key: 'incomeTax', label: 'Renta retenida (-)' },
  { key: 'otherCharge', label: 'Otros cargos (+)' },
]

export function DocumentEditor(p: { doc: ApDocument | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const d = usePurchaseDraft(p.doc)
  const { t, setText, type } = d
  const [post, setPost] = useState(false)
  const [withGoods, setWithGoods] = useState(!!p.doc?.stockLines.length)
  const [localError, setLocalError] = useState<string | null>(null)
  const save = useModuleMutation((json: unknown) => apiFetch<ApDocument>(`${AP_DOCS}${p.doc ? `/${p.doc.id}` : ''}`, { method: p.doc ? 'PUT' : 'POST', json }))
  const goodsAllowed = useModuleEnabled('inventory') && can('inv.item.view') && !type?.isNote && !d.isOpening

  async function submit() {
    if (save.isPending) return
    const body = d.build(post)
    if (typeof body === 'string') return setLocalError(body)
    setLocalError(null)
    try {
      p.onSaved((await save.mutateAsync(body)).id)
    } catch {
      // Shown below.
    }
  }
  const text = (key: 'orderNo' | 'withholdingNo' | 'notes' | 'generationCode' | 'controlNo' | 'seal', label: string, max: number, className?: string) => (
    <Field label={label} className={className}><Input value={t[key]} maxLength={max} onChange={(e) => setText({ [key]: e.target.value })} /></Field>
  )
  return (
    <div>
      <PageHeader title={p.doc ? `Modificar ${p.doc.typeName.toLowerCase()} ${p.doc.number}` : 'Nuevo comprobante de compra'} subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <ActionToolbar actions={{ grabar: () => void submit(), cancelar: p.onClose }} />
        {!p.doc && <DteButton onRead={d.fromDte} />}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field label="Proveedor" className="col-span-2"><SupplierPicker value={d.supplier} onChange={d.setSupplier} /></Field>
        <Field label="Tipo de comprobante">
          <Select value={d.typeId} onChange={(e) => d.setTypeId(e.target.value)}>
            <option value="">Elija…</option>
            {d.types.map((x) => <option key={x.id} value={x.id}>{x.code} - {x.name}</option>)}
          </Select>
        </Field>
        <Field label="Número"><Input value={t.number} maxLength={40} className="font-mono" onChange={(e) => setText({ number: e.target.value })} /></Field>
        {type?.isNote && (
          <Field label="Se aplica a" className="col-span-2">
            <Select value={d.appliesToId} onChange={(e) => d.setAppliesToId(e.target.value)}>
              <option value="">{d.supplier.party ? 'Elija el comprobante…' : 'Elija primero el proveedor'}</option>
              {p.doc?.appliesToId && !d.targets.some((x) => x.id === p.doc!.appliesToId) && <option value={p.doc.appliesToId}>{p.doc.appliesToNumber}</option>}
              {d.targets.map((x) => <option key={x.id} value={x.id}>{x.typeCode} {x.number} · {formatDate(x.issueDate)} · saldo {formatMoney(x.balance)}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Fecha del comprobante"><DateInput value={t.issueDate} onChange={(issueDate) => setText({ issueDate })} /></Field>
        <Field label="Fecha de recibido"><DateInput value={t.receivedDate} onChange={(receivedDate) => setText({ receivedDate })} /></Field>
        {!type?.isNote && (
          <Field label="Vence" hint={!t.dueDate && d.suggestedDue ? `Vacío: ${d.terms?.creditDays ?? 0} días de crédito desde el recibido.` : undefined}>
            <DateInput value={t.dueDate} onChange={(dueDate) => setText({ dueDate })} />
          </Field>
        )}
        {t.taxPeriod
          ? <Field label="Mes del libro de compras"><div className="flex gap-2"><PeriodInput value={t.taxPeriod} onChange={(taxPeriod) => setText({ taxPeriod })} /><Button size="sm" onClick={() => setText({ taxPeriod: '' })}>Quitar</Button></div></Field>
          : <Button size="sm" className="self-center justify-self-start" title="Por omisión va en el mes de la fecha del comprobante" onClick={() => setText({ taxPeriod: (t.receivedDate || t.issueDate).slice(0, 7) })}>Declarar en otro mes</Button>}
      </div>

      <SectionTitle>Montos</SectionTitle>
      <div className="mb-3 grid grid-cols-2 gap-3 rounded-md border border-gray-200 bg-white p-3 sm:grid-cols-4">
        {AMOUNTS.map(({ key, label }) => <Field key={key} label={label}><MoneyInput value={d.amounts[key]} onChange={(v) => d.setAmount(key, v)} /></Field>)}
        <div className="self-end text-right">
          <p className="text-xs text-gray-600">Total a pagar</p>
          <p className="text-lg font-semibold tabular-nums">{formatMoney(d.total)}</p>
        </div>
        {d.recalculate && <Button size="sm" className="self-end justify-self-start" onClick={d.recalculate}>Volver a calcular el IVA</Button>}
      </div>

      {goodsAllowed && (
        <div className="mb-3">
          <Checkbox label="Ingresar mercadería al inventario" checked={withGoods} onChange={(e) => setWithGoods(e.target.checked)} disabled={withGoods && d.hasGoods} />
          {withGoods && <div className="mt-2"><StockGrid lines={d.goods} onChange={d.setGoods} /></div>}
        </div>
      )}
      <SectionTitle>Distribución del costo o gasto</SectionTitle>
      <CounterpartGrid lines={d.lines} onChange={d.setLines} missing={{ side: 'debit', amount: d.remaining }} single="Monto" />
      <p className={cx('mb-3 mt-1 text-sm tabular-nums', isZeroMoney(d.remaining) ? 'text-gray-500' : 'text-amber-700')}>
        Por distribuir: {formatMoney(d.remaining)} de {formatMoney(d.cost)} (sin IVA).
        {!isZeroMoney(d.remaining) && d.terms?.expenseAccountId && ' Si la deja vacía se usa la cuenta de gasto del proveedor.'}
      </p>

      <details className="mb-3 rounded-md border border-gray-200 bg-white p-3" open={!!(t.generationCode || t.orderNo || t.notes || t.withholdingNo) || undefined}>
        <summary className="cursor-pointer text-sm font-medium">Otros datos</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {text('orderNo', 'Orden de compra', 20)}{text('withholdingNo', 'Comprobante de retención', 20)}{text('notes', 'Observaciones', 250, 'col-span-2')}
          {text('generationCode', 'Código de generación', 40, 'col-span-2')}{text('controlNo', 'Número de control', 40)}{text('seal', 'Sello de recepción', 60)}
        </div>
      </details>
      <div className="flex flex-wrap gap-6">
        {!d.isOpening && !d.hasGoods && can('ap.provision.create') && <Checkbox label="Contabilizar al grabar" checked={post} onChange={(e) => setPost(e.target.checked)} />}
        {!type?.isNote && !d.hasGoods && <Checkbox label="Es saldo inicial (contabilidad ya lo tiene)" checked={d.isOpening} onChange={(e) => d.setIsOpening(e.target.checked)} />}
        {d.hasGoods && <p className="text-sm text-gray-600">La compra con mercadería se contabiliza al grabar, en una sola partida.</p>}
      </div>
      {(localError || save.error != null) && <div className="mt-3"><Alert>{localError ?? errorMessage(save.error)}</Alert></div>}
    </div>
  )
}
