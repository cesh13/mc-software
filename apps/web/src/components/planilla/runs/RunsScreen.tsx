'use client'

import { useState } from 'react'
import { RUN_STATUS_LABELS, type RunStatus, type RunType } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { useRuns, useSeesSalaries } from '../use-payroll'
import { NewRunDialog } from './NewRunDialog'
import { RunView } from './RunView'

const TITLES: Record<RunType, { title: string; empty: string }> = {
  planilla: { title: 'Planillas', empty: 'No hay planillas en el año.' },
  aguinaldo: { title: 'Aguinaldo', empty: 'No hay aguinaldo generado en el año.' },
  liquidacion: { title: 'Liquidaciones', empty: 'No hay liquidaciones en el año.' },
}

export function StatusBadge({ status }: { status: RunStatus }) {
  const color = {
    borrador: 'bg-gray-100 text-gray-700', calculada: 'bg-amber-100 text-amber-900', cerrada: 'bg-green-100 text-green-900', anulada: 'bg-red-50 text-red-700',
  }[status]
  return <span className={cx('inline-block rounded px-1.5 py-0.5 text-xs font-medium', color)}>{RUN_STATUS_LABELS[status]}</span>
}

// Planilla, aguinaldo and liquidaciones share the same list and the same steps.
export function RunsScreen({ type }: { type: RunType }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const sees = useSeesSalaries()
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const list = useRuns(type, year.length === 4 ? year : String(new Date().getFullYear()))
  if (openId) return <RunView id={openId} onClose={() => setOpenId(null)} />

  const rows = list.data ?? []
  const { title, empty } = TITLES[type]
  return (
    <div>
      <PageHeader title={title} subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ActionToolbar shortcuts={!adding} actions={{ agregar: can('pay.run.capture') ? () => setAdding(true) : undefined }} />
        <Field label="Año"><Input inputMode="numeric" maxLength={4} className="w-24" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} /></Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && rows.length === 0 && <p className="py-6 text-sm text-gray-500">{empty} {can('pay.run.capture') && 'Use Agregar para generar la primera.'}</p>}
      {rows.length > 0 && (
        <Table aria-label={title}>
          <thead>
            <tr>
              <Th>Descripción</Th><Th className="w-28">Fecha de pago</Th><Th className="w-20 text-right">Empleados</Th>
              {sees && <><Th className="w-28 text-right">Ingresos</Th><Th className="w-28 text-right">Descuentos</Th><Th className="w-28 text-right">Líquido</Th></>}
              <Th className="w-24">Estado</Th><Th className="w-24">Partida</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id} tabIndex={0} className={cx(rowClass, 'cursor-pointer', r.status === 'anulada' && 'text-gray-400')}
                onClick={() => setOpenId(r.id)} onKeyDown={(e) => e.key === 'Enter' && setOpenId(r.id)}
              >
                <Td className="font-medium">{r.label}</Td><Td>{formatDate(r.payDate)}</Td><Td className="text-right tabular-nums">{r.employees || ''}</Td>
                {sees && <><MoneyTd value={r.gross} /><MoneyTd value={r.deductions} /><MoneyTd value={r.net} bold /></>}
                <Td><StatusBadge status={r.status} /></Td><Td>{r.isPosted ? 'Generada' : ''}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {adding && <NewRunDialog type={type} onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpenId(id) }} />}
    </div>
  )
}
