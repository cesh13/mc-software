'use client'

import { useState } from 'react'
import { FA_STATUS_LABELS, periodLabel, type FaAsset } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { useAccounts } from '@/components/contabilidad/coa/use-coa'
import { Attachments } from '@/components/ui/attachments'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { ActionToolbar } from '@/components/ui/toolbar'
import { annualPercent, yearsText } from '../format'
import { FA_API, useAsset, useFaMutation } from '../use-fixed-assets'
import { ACCOUNTS } from './asset-values'
import { AssetEditor } from './AssetEditor'
import { Column } from './AssetFields'
import { Figure } from './AssetFigures'
import { RetireDialog } from './RetireDialog'
import { ScheduleTable } from './ScheduleTable'

const named = (code: string | null, name: string | null) => (code ? `${code} - ${name ?? ''}` : '')

function Sheet({ a }: { a: FaAsset }) {
  const { byId } = useAccounts()
  return (
    <div className="grid items-start gap-3 lg:grid-cols-3 print:grid-cols-2">
      <Column title="El activo">
        <dl className="flex flex-col gap-1 text-sm">
          <Figure label="Clasificación" value={named(a.categoryCode, a.categoryName)} />
          <Figure label="Área o ubicación" value={named(a.locationCode, a.locationName)} />
          <Figure label="Responsable" value={named(a.custodianCode, a.custodianName)} />
          <Figure label="Modelo" value={a.model ?? ''} />
          <Figure label="Serie" value={a.serial ?? ''} />
          <Figure label="Garantía" value={a.warranty ?? ''} />
          <Figure label="Proveedor" value={named(a.supplierCode, a.supplierName)} />
        </dl>
        {a.notes && <p className="whitespace-pre-line text-sm text-gray-700">{a.notes}</p>}
      </Column>
      <Column title="Compra y depreciación">
        <dl className="flex flex-col gap-1 text-sm">
          <Figure label="Fecha de compra" value={formatDate(a.acquisitionDate)} />
          {a.inServiceDate && <Figure label="Puesta en servicio" value={formatDate(a.inServiceDate)} />}
          <Figure label="Valor de la compra" value={formatMoney(a.acquisitionCost)} />
          {a.isDepreciable && (
            <>
              <Figure label="Valor residual" value={formatMoney(a.salvageValue)} />
              <Figure label="Valor a depreciar" value={formatMoney(a.depreciable)} />
              <Figure label="Vida útil" value={`${yearsText(a.usefulLifeMonths)} años (${annualPercent(a.usefulLifeMonths)} anual)`} />
              <Figure label="Cuota mensual" value={formatMoney(a.monthly)} />
            </>
          )}
          <Figure label="Cuotas aplicadas" value={`${a.installments}${a.usefulLifeMonths ? ` de ${a.usefulLifeMonths}` : ''}`} />
          <Figure label="Último mes depreciado" value={a.lastPeriod ? periodLabel(a.lastPeriod) : ''} />
          <Figure label="Depreciación acumulada" value={formatMoney(a.accumulated)} />
          <Figure label="Pendiente de depreciar" value={formatMoney(a.remaining)} />
          <Figure label="Valor en libros" value={formatMoney(a.bookValue)} />
        </dl>
        {!a.isDepreciable && <p className="text-sm text-gray-600">Este activo no se deprecia.</p>}
      </Column>
      <Column title="Contabilidad">
        <dl className="flex flex-col gap-2 text-sm">
          {ACCOUNTS.map(([key, label]) => {
            const acc = a[key] ? byId.get(a[key]) : undefined
            return (
              <div key={key}>
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd>{acc ? <><span className="font-mono text-xs">{acc.code}</span> {acc.name}</> : <span className="text-gray-400">(sin cuenta)</span>}</dd>
              </div>
            )
          })}
          <div><dt className="text-xs text-gray-500">Centro de costo contable</dt><dd>{a.costCenterCode ?? <span className="text-gray-400">(sin centro)</span>}</dd></div>
        </dl>
      </Column>
    </div>
  )
}

export function AssetView({ id, onClose }: { id: string; onClose: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [mode, setMode] = useState<'view' | 'edit' | 'retire'>('view')
  const [schedule, setSchedule] = useState(false)
  const query = useAsset(id)
  const reactivate = useFaMutation(() => apiFetch(`${FA_API}/assets/${id}/reactivate`, { method: 'POST' }))
  const a = query.data
  if (mode === 'edit' && a) return <AssetEditor asset={a} onClose={() => setMode('view')} onSaved={() => setMode('view')} />
  return (
    <div>
      <h1 className="hidden text-lg font-semibold print:block">{empresa.name}</h1>
      <PageHeader
        title={a ? `${a.code} - ${a.name}` : 'Activo'}
        subtitle={a ? FA_STATUS_LABELS[a.status] : empresa.name}
        actions={a && (
          <>
            {a.isDepreciable && <Button onClick={() => setSchedule(!schedule)}>{schedule ? 'Ocultar cuotas' : 'Ver depreciación'}</Button>}
            {can('fa.asset.retire') && (a.isActive
              ? <Button variant="danger" onClick={() => setMode('retire')}>Retirar</Button>
              : <Button disabled={reactivate.isPending} onClick={() => reactivate.mutate(undefined)}>Reactivar</Button>)}
          </>
        )}
      />
      <div className="mb-3">
        <ActionToolbar
          shortcuts={mode === 'view'}
          actions={{
            modificar: a?.isActive && can('fa.asset.manage') ? () => setMode('edit') : undefined, imprimir: openPrintPreview, cancelar: onClose,
          }}
        />
      </div>
      {query.isLoading && <Loading />}
      {(query.error ?? reactivate.error) != null && <div className="mb-3"><Alert>{errorMessage(query.error ?? reactivate.error)}</Alert></div>}
      {a && (
        <div className="flex flex-col gap-4">
          {a.retiredOn && <Alert kind="warning">Retirado el {formatDate(a.retiredOn)}: {a.retiredReason}. El retiro no genera partida contable.</Alert>}
          <Sheet a={a} />
          {schedule && <ScheduleTable id={a.id} />}
          <div className="max-w-xl print:hidden"><Attachments entity="fa.asset" entityId={a.id} canEdit={can('fa.asset.manage')} /></div>
        </div>
      )}
      {mode === 'retire' && a && <RetireDialog asset={a} onClose={() => setMode('view')} />}
    </div>
  )
}
