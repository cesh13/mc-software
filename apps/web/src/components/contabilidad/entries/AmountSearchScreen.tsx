'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { AMOUNT_SEARCH_LIMIT, isZeroMoney, ZERO, type AmountSearchResult } from '@accounting/shared'
import { apiFetch, errorMessage, qs } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { AccountPicker } from '../AccountPicker'
import { Button, cx } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { ExportButtons } from '@/components/ui/export-buttons'
import { MoneyInput } from '@/components/ui/money-input'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { amountHitsDoc } from '../reports/export-docs-analysis'
import { GL_API } from './use-gl-setup'

type Form = {
  amount: string; amountTo: string; from: string; to: string
  scope: 'linea' | 'total'; side: 'ambos' | 'cargo' | 'abono'; accountId: string | null; includeVoided: boolean
}
const EMPTY: Form = { amount: ZERO, amountTo: ZERO, from: '', to: '', scope: 'linea', side: 'ambos', accountId: null, includeVoided: false }

const searched = (f: Form) =>
  `Monto ${formatMoney(f.amount)}${isZeroMoney(f.amountTo) ? '' : ` a ${formatMoney(f.amountTo)}`}` +
  `${f.from ? `, desde ${formatDate(f.from)}` : ''}${f.to ? `, hasta ${formatDate(f.to)}` : ''}`

// "Consultar montos": finds the entries of any month that carry an amount.
export function AmountSearchScreen() {
  const { empresa } = useEmpresa()
  const router = useRouter()
  const { can } = usePermissions()
  const [form, setForm] = useState<Form>(EMPTY)
  const [asked, setAsked] = useState<Form | null>(null)
  const patch = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }))
  const { data, isFetching, error } = useQuery<AmountSearchResult>({
    queryKey: ['gl', 'by-amount', empresa.id, asked],
    queryFn: () => apiFetch(`${GL_API}/entries/by-amount${qs({
      ...asked!, amountTo: isZeroMoney(asked!.amountTo) ? null : asked!.amountTo,
    })}`),
    enabled: asked !== null,
  })
  const ready = !isZeroMoney(form.amount) || !isZeroMoney(form.amountTo)
  const open = (id: string) => router.push(`/contabilidad/partidas?id=${encodeURIComponent(id)}`)
  const byLine = asked?.scope !== 'total'

  return (
    <div>
      <PageHeader
        title="Consultar montos" subtitle={`${empresa.name} · busca partidas de cualquier mes por su monto`}
        actions={can('gl.report.export') && <ExportButtons doc={data?.hits.length && !isFetching ? () => amountHitsDoc(data.hits, byLine, searched(asked!)) : null} />}
      />
      <form
        className="mb-4 flex flex-wrap items-start gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50 p-3 print:hidden"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) setAsked({ ...form })
        }}
      >
        <Field label="Monto" className="w-36"><MoneyInput autoFocus value={form.amount} onChange={(amount) => patch({ amount })} /></Field>
        <Field label="Hasta (opcional)" className="w-36" hint="Vacío = monto exacto">
          <MoneyInput value={form.amountTo} onChange={(amountTo) => patch({ amountTo })} />
        </Field>
        <Field label="Buscar en">
          <Select value={form.scope} onChange={(e) => patch({ scope: e.target.value as Form['scope'] })}>
            <option value="linea">Líneas de la partida</option>
            <option value="total">Total de la partida</option>
          </Select>
        </Field>
        <Field label="Lado">
          <Select value={form.side} onChange={(e) => patch({ side: e.target.value as Form['side'] })}>
            <option value="ambos">Cargo o abono</option>
            <option value="cargo">Solo cargos</option>
            <option value="abono">Solo abonos</option>
          </Select>
        </Field>
        <Field label="Desde" className="w-36"><DateInput value={form.from} onChange={(from) => patch({ from })} /></Field>
        <Field label="Hasta" className="w-36"><DateInput value={form.to} onChange={(to) => patch({ to })} /></Field>
        <div className="flex w-56 flex-col gap-1">
          <label htmlFor="amount-account" className="text-xs font-medium uppercase tracking-wide text-gray-500">Cuenta (opcional)</label>
          <AccountPicker id="amount-account" detailOnly value={form.accountId} onChange={(a) => patch({ accountId: a?.id ?? null })} />
        </div>
        <div className="flex items-center gap-4 self-center">
          <Checkbox label="Incluir anuladas" checked={form.includeVoided} onChange={(e) => patch({ includeVoided: e.target.checked })} />
          <Button type="submit" variant="primary" disabled={!ready}>Buscar</Button>
        </div>
      </form>
      {error != null && <Alert>{errorMessage(error)}</Alert>}
      {isFetching && <Loading label="Buscando…" />}
      {!asked && <p className="py-6 text-sm text-gray-500">Escriba un monto y presione Enter o Buscar.</p>}
      {data && !isFetching && data.hits.length === 0 && <p className="py-6 text-sm text-gray-500">Ninguna partida tiene ese monto.</p>}
      {data && !isFetching && data.hits.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">
            {data.truncated
              ? `Se muestran los primeros ${AMOUNT_SEARCH_LIMIT} resultados; use fechas o una cuenta para reducirlos.`
              : `${data.hits.length} ${data.hits.length === 1 ? 'resultado' : 'resultados'}.`}{' '}
            Haga clic en una fila para abrir la partida.
          </p>
          <Table>
            <thead>
              <tr>
                <Th>Fecha</Th><Th>Tipo</Th><Th>Número</Th>
                {byLine && <><Th>Cuenta</Th><Th>C.C.</Th></>}
                <Th>{byLine ? 'Detalle' : 'Concepto'}</Th>
                <Th className="text-right">Cargo</Th><Th className="text-right">Abono</Th><Th>Estado</Th>
              </tr>
            </thead>
            <tbody>
              {data.hits.map((h) => (
                <tr
                  key={`${h.entryId}-${h.lineNo}`}
                  tabIndex={0}
                  title="Abrir partida"
                  className={cx(rowClass, 'cursor-pointer', !h.isActive && 'text-gray-400 line-through')}
                  onClick={() => open(h.entryId)}
                  onKeyDown={(e) => e.key === 'Enter' && open(h.entryId)}
                >
                  <Td className="whitespace-nowrap">{formatDate(h.date)}</Td>
                  <Td className="font-mono text-xs">{h.entryTypeCode}</Td>
                  <Td className="font-mono text-xs">{h.number}</Td>
                  {byLine && (
                    <>
                      <Td><span className="mr-2 font-mono text-xs">{h.accountCode}</span>{h.accountName}</Td>
                      <Td className="font-mono text-xs">{h.costCenterCode}</Td>
                    </>
                  )}
                  <Td className="max-w-[20rem] truncate">{h.detail ?? h.concept}</Td>
                  <MoneyTd value={h.debit} /><MoneyTd value={h.credit} />
                  <Td className="whitespace-nowrap text-xs">{!h.isActive ? 'Anulada' : h.status === 'aplicada' ? 'Aplicada' : 'Borrador'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  )
}
