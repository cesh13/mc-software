'use client'

import { useState } from 'react'
import { INV_COUNT_STATUS_LABELS } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Table, Td, Th, rowClass } from '@/components/ui/table'
import { ActionToolbar } from '@/components/ui/toolbar'
import { CountSheet } from './CountSheet'
import { NewCountDialog } from './NewCountDialog'
import { useCounts } from './use-counts'

// Toma física (legacy fisico01-04): contar por bodega y ajustar al aprobar.
export function CountsScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const list = useCounts()
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  if (openId) return <CountSheet id={openId} onClose={() => setOpenId(null)} />
  return (
    <div>
      <PageHeader title="Toma física" subtitle={empresa.name} />
      <div className="mb-3 flex">
        <ActionToolbar shortcuts={!adding} actions={{ agregar: can('inv.count.capture') ? () => setAdding(true) : undefined }} />
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data?.length === 0 && <p className="py-6 text-sm text-gray-500">No hay tomas físicas. Use Agregar para abrir la primera.</p>}
      {!!list.data?.length && (
        <Table aria-label="Tomas físicas">
          <thead>
            <tr>
              <Th className="w-24">Número</Th><Th className="w-28">Fecha</Th><Th>Bodega</Th><Th className="w-24">Grupo</Th>
              <Th>Observaciones</Th><Th className="w-28">Estado</Th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((r) => (
              <tr key={r.id} className={cx(rowClass, 'cursor-pointer', r.status === 'descartada' && 'text-gray-400')} onClick={() => setOpenId(r.id)}>
                <Td className="font-mono text-xs">
                  <button type="button" className="hover:underline focus-visible:underline" onClick={() => setOpenId(r.id)}>{r.number}</button>
                </Td>
                <Td>{formatDate(r.date)}</Td><Td>{r.warehouseCode} - {r.warehouseName}</Td>
                <Td className="font-mono text-xs">{r.groupCode ?? 'Todos'}</Td><Td>{r.notes ?? ''}</Td>
                <Td>{INV_COUNT_STATUS_LABELS[r.status]}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {adding && <NewCountDialog onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); setOpenId(id) }} />}
    </div>
  )
}
