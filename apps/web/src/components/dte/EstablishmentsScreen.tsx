'use client'

import { useState } from 'react'
import { CONTINGENCY_TYPES, type DteEstablishment } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation, useCatalogApi } from '@/lib/use-api'
import { SetupScreen } from '@/components/contabilidad/entries/SetupScreen'
import { FormDialog } from '@/components/inventario/FormDialog'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog } from '@/components/ui/feedback'
import { Table, Td, Th } from '@/components/ui/table'
import { ContingencyDialog } from './ContingencyDialog'
import { ControlNumbersDialog } from './ControlNumbersDialog'
import { CONTINGENCY_STATES, DTE, localTime, type Contingency } from './use-dte'

type Row = DteEstablishment
type Ask = { kind: 'enter' | 'leave' | 'numbers'; row: Row } | { kind: 'fix'; event: Contingency }

// Establecimientos y puntos de venta registrados en Hacienda, y su contingencia.
export function EstablishmentsScreen() {
  const { can } = usePermissions()
  const [inactive, setInactive] = useState(false)
  const [ask, setAsk] = useState<Ask | null>(null)
  const list = useApi<Row[]>(`${DTE}/establishments`, { inactive: inactive ? 1 : undefined })
  const events = useApi<Contingency[]>(`${DTE}/contingencies`)
  const { save, setActive } = useCatalogApi(`${DTE}/establishments`)
  const leave = useApiMutation((id: string) => apiFetch(`${DTE}/establishments/${id}/contingency/leave`, { json: {} }))
  const act = (kind: 'enter' | 'leave' | 'numbers', row: Row) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    leave.reset()
    setAsk({ kind, row })
  }
  const nameOf = (id: string) => list.data?.find((e) => e.id === id)?.name ?? ''
  const close = () => setAsk(null)
  return (
    <>
      <SetupScreen<Row>
        title="Establecimientos" managePermission="dte.settings.manage" noun="establecimiento" deactivateNote="Sus series dejarán de emitir."
        rows={list.data} loading={list.isLoading} error={list.error} showInactive={inactive} onShowInactive={setInactive} setActive={setActive}
        emptyMessage="No hay establecimientos. Agregue uno con los códigos que tiene registrados en Hacienda."
        columns={[
          { label: 'Establecimiento', className: 'w-36 font-mono text-xs', render: (r) => r.code },
          { label: 'Punto de venta', className: 'w-32 font-mono text-xs', render: (r) => r.pos },
          { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</> },
          { label: 'Contingencia', className: 'w-44', render: (r) => (r.contingencyId
            ? <span className="flex items-center gap-2 font-medium text-amber-900">Activa {can('dte.contingency.enter') && <Button size="sm" onClick={act('leave', r)}>Salir</Button>}</span>
            : r.isActive && can('dte.contingency.enter') && <Button size="sm" onClick={act('enter', r)}>Entrar</Button>) },
          { label: 'Numeración', className: 'w-28', render: (r) => <Button size="sm" onClick={act('numbers', r)}>Ver</Button> },
        ]}
        renderDialog={(state, done, onSaved) => {
          const edit = state.mode === 'edit' ? state.item : null
          return (
            <FormDialog key={edit?.id ?? 'add'} title={`${edit ? 'Modificar' : 'Agregar'} establecimiento`} editing={!!edit} saving={save.isPending} error={save.error} onClose={done}
              fields={[
                { key: 'code', label: 'Código del establecimiento', kind: 'text', maxLength: 4, upper: true, required: true }, { key: 'pos', label: 'Código del punto de venta', kind: 'text', maxLength: 4, upper: true, required: true },
                { key: 'name', label: 'Nombre', kind: 'text', maxLength: 80, required: true, span: 2 }, { key: 'phone', label: 'Teléfono', kind: 'text', maxLength: 30 }, { key: 'address', label: 'Dirección', kind: 'text', maxLength: 200, span: 2 },
              ]}
              initial={{ code: edit?.code ?? 'M001', pos: edit?.pos ?? 'P001', name: edit?.name ?? '', phone: edit?.phone ?? '', address: edit?.address ?? '' }}
              onSave={async (input) => onSaved({ ...edit, ...input, ...(await save.mutateAsync({ id: edit?.id, input })), isActive: edit?.isActive ?? true } as Row)} />
          )
        }} />
      {!!events.data?.length && (
        <section className="mt-6">
          <h2 className="mb-1 text-sm font-semibold">Contingencias</h2>
          <Table aria-label="Contingencias">
            <thead><tr><Th>Establecimiento</Th><Th className="w-32">Desde</Th><Th className="w-32">Hasta</Th><Th>Causa</Th><Th className="w-32 text-right">Por enviar</Th><Th>Estado</Th></tr></thead>
            <tbody>{events.data.map((e) => (
              <tr key={e.id}>
                <Td>{nameOf(e.establishmentId)}</Td><Td>{localTime(e.startedAt)}</Td><Td>{e.endedAt && localTime(e.endedAt)}</Td><Td>{CONTINGENCY_TYPES[e.type]}{e.reason && `: ${e.reason}`}</Td><Td className="text-right tabular-nums">{e.documents || ''}</Td>
                <Td>{CONTINGENCY_STATES[e.state]}{e.message && <span className="block text-xs text-red-700">{e.message}</span>}{e.state === 'rechazada' && can('dte.contingency.enter') && <Button size="sm" className="mt-1" onClick={() => setAsk({ kind: 'fix', event: e })}>Corregir y reenviar</Button>}</Td>
              </tr>))}</tbody>
          </Table>
        </section>
      )}
      {ask?.kind === 'enter' && <ContingencyDialog title={`Entrar en contingencia: ${ask.row.name}`} path={`establishments/${ask.row.id}/contingency`} onClose={close} />}
      {ask?.kind === 'fix' && <ContingencyDialog title="Corregir contingencia" path={`contingencies/${ask.event.id}/retry`} initial={ask.event} onClose={close} />}
      {ask?.kind === 'numbers' && <ControlNumbersDialog establishment={ask.row} onClose={close} />}
      <ConfirmDialog open={ask?.kind === 'leave'} title="Salir de contingencia" confirmLabel={leave.isPending ? 'Un momento…' : 'Salir e informar'} onClose={close}
        onConfirm={() => ask?.kind === 'leave' && !leave.isPending && leave.mutate(ask.row.id, { onSuccess: close })}
        message={<>El sistema informa la contingencia a Hacienda y después envía los documentos emitidos. ¿Ya volvió el servicio?{leave.error != null && <span className="mt-2 block"><Alert>{errorMessage(leave.error)}</Alert></span>}</>} />
    </>
  )
}
