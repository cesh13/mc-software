'use client'

import { useState } from 'react'
import { PARAM_KINDS, PARAM_LABELS, type ParamKind, type ParamSet } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button, cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Td, Th } from '@/components/ui/table'
import { PAY_API, usePay, usePayMutation } from '../use-payroll'
import { ParamDialog } from './ParamDialog'
import { PARAM_SPECS, show } from './spec'

// Legal values by effective date. Nothing here is fixed in the program: the
// accountant confirms each value or adds the one that starts on another date.
export function ParamsScreen() {
  const { empresa } = useEmpresa()
  const editable = usePermissions().can('pay.config.manage')
  const list = usePay<ParamSet[]>('/params')
  const load = usePayMutation(() => apiFetch(`${PAY_API}/params/defaults`, { method: 'POST' }))
  const [dialog, setDialog] = useState<{ param: ParamSet; renew: boolean } | null>(null)
  const params = list.data ?? []
  const missing = PARAM_KINDS.filter((k) => !params.some((p) => p.kind === k))
  const pending = params.filter((p) => !p.isConfirmed).length
  return (
    <div>
      <PageHeader title="Parámetros de ley" subtitle={empresa.name} />
      {list.isLoading && <Loading />}
      {(list.error ?? load.error) != null && <div className="mb-3"><Alert>{errorMessage(list.error ?? load.error)}</Alert></div>}
      {list.data && missing.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          <span className="grow">
            {params.length === 0 ? 'Para empezar, cargue los conceptos y los valores de ley que trae el programa.' : `Falta: ${missing.map((k) => PARAM_LABELS[k]).join(', ')}.`} Después podrá revisarlos uno por uno.
          </span>
          {editable && <Button variant="primary" disabled={load.isPending} onClick={() => load.mutate(undefined)}>Cargar valores iniciales</Button>}
        </div>
      )}
      {pending > 0 && (
        <div className="mb-4">
          <Alert kind="warning">Hay {pending} {pending === 1 ? 'valor' : 'valores'} sin confirmar. Compárelos con el decreto vigente y presione Confirmar. Mientras tanto se usan, y la planilla lo avisa.</Alert>
        </div>
      )}
      <div className="flex flex-col gap-4">
        {PARAM_KINDS.map((k) => {
          const rows = params.filter((p) => p.kind === k)
          return rows.length > 0 && <Group key={k} kind={k} rows={rows} editable={editable} onOpen={(param, renew) => setDialog({ param, renew })} />
        })}
      </div>
      {dialog && <ParamDialog {...dialog} onClose={() => setDialog(null)} />}
    </div>
  )
}

function Group({ kind, rows, editable, onOpen }: { kind: ParamKind; rows: ParamSet[]; editable: boolean; onOpen: (p: ParamSet, renew: boolean) => void }) {
  const confirm = usePayMutation((p: ParamSet) => apiFetch(`${PAY_API}/params/${p.id}/${p.isConfirmed ? 'unconfirm' : 'confirm'}`, { method: 'POST' }))
  const today = new Date().toLocaleDateString('en-CA')
  const current = rows.find((p) => p.effectiveFrom <= today) ?? null // Newest first.
  return (
    <section className="rounded-md border border-gray-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-900">{PARAM_LABELS[kind]}</h2>
        {editable && <Button size="sm" onClick={() => onOpen(rows[0]!, true)}>Nueva vigencia</Button>}
      </div>
      {confirm.error != null && <Alert>{errorMessage(confirm.error)}</Alert>}
      {rows.map((p) => (
        <div key={p.id} className="flex flex-col gap-2 border-t border-gray-100 py-2 first-of-type:border-t-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={p === current ? 'font-semibold' : 'text-gray-600'}>Desde {formatDate(p.effectiveFrom)}{p === current ? ' (vigente)' : p.effectiveFrom > today ? ' (futuro)' : ' (anterior)'}</span>
            <span className={cx('rounded px-1.5 py-0.5 text-xs font-medium', p.isConfirmed ? 'bg-green-100 text-green-900' : 'bg-amber-100 text-amber-900')}>
              {p.isConfirmed ? `Confirmado ${formatDate(p.confirmedAt)}` : 'Sin confirmar'}
            </span>
            {editable && (
              <span className="ml-auto flex gap-1 print:hidden">
                <Button size="sm" variant="ghost" onClick={() => onOpen(p, false)}>Modificar</Button>
                <Button size="sm" disabled={confirm.isPending} onClick={() => confirm.mutate(p)}>{p.isConfirmed ? 'Quitar confirmación' : 'Confirmar'}</Button>
              </span>
            )}
          </div>
          <Values param={p} />
          {p.source && <p className="text-xs text-gray-500">{p.source}</p>}
        </div>
      ))}
    </section>
  )
}

function Values({ param }: { param: ParamSet }) {
  const spec = PARAM_SPECS[param.kind]
  const value = param.value as Record<string, unknown>
  return (
    <>
      {spec.cells.length > 0 && (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {spec.cells.map((c) => <div key={c.key} className="flex gap-1.5"><dt className="text-gray-500">{c.label}:</dt><dd className="font-medium tabular-nums">{show(c.type, value[c.key])}</dd></div>)}
        </dl>
      )}
      {spec.tables && (
        <div className="grid gap-3 lg:grid-cols-2">
          {spec.tables.map((t) => (
            <table key={t.key} className="w-full self-start border-collapse text-sm">
              <caption className="pb-1 text-left text-xs font-medium text-gray-600">{t.label}</caption>
              <thead><tr>{t.columns.map((c) => <Th key={c.key}>{c.label}</Th>)}</tr></thead>
              <tbody>
                {(value[t.key] as Record<string, unknown>[]).map((r, i) => (
                  <tr key={i}>{t.columns.map((c) => <Td key={c.key} className="tabular-nums">{show(c.type, r[c.key])}</Td>)}</tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      )}
    </>
  )
}
