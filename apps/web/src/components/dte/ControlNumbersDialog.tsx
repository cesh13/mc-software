'use client'

import { useState } from 'react'
import { DTE_TYPE_LABELS, type DteEstablishment } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Input } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { DTE, type ControlNumber } from './use-dte'

// Last control number of the year. Asked once, when the empresa comes from another program.
export function ControlNumbersDialog({ establishment: e, onClose }: { establishment: DteEstablishment; onClose: () => void }) {
  const { can } = usePermissions()
  const path = `${DTE}/establishments/${e.id}/numbers`
  const list = useApi<ControlNumber[]>(path)
  const save = useApiMutation((v: { type: string | null; last: number }) => apiFetch(path, { method: 'PUT', json: v }))
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const year = new Date().getFullYear()
  return (
    <Dialog open wide title={`Numeración de ${e.code} ${e.pos}`} onClose={onClose} footer={<Button onClick={onClose}>Cerrar (Esc)</Button>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gray-700">Último número de control usado en {year}. El correlativo vuelve a 1 cada año. Si este año ya se emitieron documentos con otro programa, escriba aquí el último para que el sistema siga con el que sigue.</p>
        {list.isLoading && <Loading />}
        {(save.error ?? list.error) != null && <Alert>{errorMessage(save.error ?? list.error)}</Alert>}
        {list.data && (
          <Table aria-label="Correlativos">
            <thead><tr><Th>Documentos</Th><Th className="w-40 text-right">Último usado</Th>{can('dte.settings.manage') && <Th className="w-64">Cambiar a</Th>}</tr></thead>
            <tbody>{list.data.map((n) => {
              const key = n.type ?? 'todos'
              const text = drafts[key] ?? ''
              return (
                <tr key={key}>
                  <Td>{n.type ? DTE_TYPE_LABELS[n.type] : 'Todos los tipos'}</Td><Td className="text-right tabular-nums">{n.defined ? n.last : 'Sin indicar'}</Td>
                  {can('dte.settings.manage') && (
                    <Td><span className="flex gap-2">
                      <Input value={text} inputMode="numeric" maxLength={12} aria-label="Último número" className="text-right" onChange={(ev) => setDrafts({ ...drafts, [key]: ev.target.value.replace(/\D/g, '') })} />
                      <Button size="sm" disabled={!text || save.isPending} onClick={() => save.mutate({ type: n.type, last: Number(text) }, { onSuccess: () => setDrafts({}) })}>Grabar</Button>
                    </span></Td>
                  )}
                </tr>
              )
            })}</tbody>
          </Table>
        )}
      </div>
    </Dialog>
  )
}
