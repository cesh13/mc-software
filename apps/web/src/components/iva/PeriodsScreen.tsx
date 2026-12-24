'use client'

import { useState } from 'react'
import { REOPEN_REASON_MIN, periodLabel } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { TAX_API, useTaxMutation, useTaxQuery } from './use-tax'

type Row = { period: string; status: 'open' | 'closed' | 'filed'; closedAt: string | null }
type Act = 'close' | 'reopen' | 'file'

const STATUS = { open: 'Abierto', closed: 'Cerrado', filed: 'Presentado' } as const
const TEXT: Record<Act, { title: string; confirm: string; message: (m: string) => string; input?: string; min: number }> = {
  close: { title: 'Cerrar mes de IVA', confirm: 'Cerrar mes', min: 0, message: (m) => `¿Desea cerrar ${m}? En un mes cerrado no se agregan, cambian ni anulan documentos.` },
  reopen: {
    title: 'Reabrir mes de IVA', confirm: 'Reabrir mes', min: REOPEN_REASON_MIN, input: 'Motivo (obligatorio, queda en la bitácora)',
    message: (m) => `¿Desea reabrir ${m}? Se podrán cambiar los documentos de ese mes otra vez.`,
  },
  file: {
    title: 'Marcar como presentado', confirm: 'Marcar presentado', min: 1, input: 'Número de la declaración',
    message: (m) => `La declaración de ${m} ya se presentó a Hacienda. El mes quedará cerrado y no se podrá reabrir.`,
  },
}

export function PeriodsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [text, setText] = useState('')
  const [ask, setAsk] = useState<{ period: string; act: Act } | null>(null)
  const list = useTaxQuery<Row[]>('/periods', { year })
  const run = useTaxMutation((v: { period: string; act: Act }) =>
    apiFetch(`${TAX_API}/periods/${v.period}/${v.act}`, { json: v.act === 'file' ? { ref: text } : { reason: text } }))
  const open = (period: string, act: Act) => { run.reset(); setText(''); setAsk({ period, act }) }
  const t = TEXT[ask?.act ?? 'close']
  async function confirm() {
    if (!ask || run.isPending || text.trim().length < t.min) return
    try { await run.mutateAsync(ask); setAsk(null) } catch { /* shown in the dialog */ }
  }
  const button = (r: Row, act: Act, permission: string, label: string) =>
    can(permission) && <Button size="sm" disabled={run.isPending} onClick={() => open(r.period, act)}>{label}</Button>
  return (
    <div>
      <PageHeader title="Cierre de mes de IVA" subtitle={empresa.name} />
      <div className="mb-3 flex">
        <Field label="Año">
          <Select value={year} onChange={(e) => setYear(e.target.value)}>
            {Array.from({ length: 8 }, (_, k) => String(new Date().getFullYear() - k)).map((y) => <option key={y}>{y}</option>)}
          </Select>
        </Field>
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && (
        <Table aria-label="Meses" className="max-w-3xl">
          <thead><tr><Th>Mes</Th><Th className="w-28">Estado</Th><Th className="w-28">Cerrado el</Th><Th className="w-64" /></tr></thead>
          <tbody>
            {list.data.map((r) => (
              <tr key={r.period}>
                <Td>{periodLabel(r.period)}</Td><Td>{STATUS[r.status]}</Td><Td>{formatDate(r.closedAt)}</Td>
                <Td>
                  <span className="flex justify-end gap-2">
                    {r.status === 'open' && button(r, 'close', 'tax.period.close', 'Cerrar')}
                    {r.status === 'closed' && button(r, 'file', 'tax.period.file', 'Marcar presentado')}
                    {r.status === 'closed' && button(r, 'reopen', 'tax.period.reopen', 'Reabrir')}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog open={ask !== null} title={t.title} confirmLabel={t.confirm} onConfirm={() => void confirm()} onClose={() => setAsk(null)} message={(
        <>
          {ask && t.message(periodLabel(ask.period))}
          {t.input && (
            <label className="mt-3 block text-sm">
              {t.input}
              <Input className="mt-1 w-full" value={text} maxLength={200} autoFocus onChange={(e) => setText(e.target.value)} />
              {text.trim().length < t.min && t.min > 1 && <span className="mt-1 block text-xs text-gray-500">Al menos {t.min} caracteres.</span>}
            </label>
          )}
          {run.error != null && <span className="mt-2 block text-red-700">{errorMessage(run.error)}</span>}
        </>
      )} />
    </div>
  )
}
