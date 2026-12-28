'use client'

import { useState } from 'react'
import type { IncomeCode } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { TAX_API, useTaxMutation, useTaxQuery } from './use-tax'

const NEW: IncomeCode = { code: '', name: '', rate: '10', isActive: true }

export function IncomeCodes() {
  const { can } = usePermissions()
  const editable = can('tax.income_code.manage')
  const list = useTaxQuery<IncomeCode[]>('/income/codes')
  const [edit, setEdit] = useState<{ row: IncomeCode; isNew: boolean } | null>(null)
  const save = useTaxMutation((v: IncomeCode) => apiFetch(`${TAX_API}/income/codes`, { method: 'PUT', json: v }))
  const open = (row: IncomeCode, isNew: boolean) => { save.reset(); setEdit({ row, isNew }) }
  const change = (patch: Partial<IncomeCode>) => edit && setEdit({ ...edit, row: { ...edit.row, ...patch } })
  const go = async () => {
    if (!edit) return
    try { await save.mutateAsync(edit.row); setEdit(null) } catch { /* shown in the dialog */ }
  }
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">Códigos de ingreso de renta</h2>
        {editable && <Button size="sm" onClick={() => open(NEW, true)}>Agregar código</Button>}
      </div>
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data?.length === 0 && <p className="text-sm text-gray-500">Agregue los códigos que usa la empresa, según el instructivo del F14.</p>}
      {!!list.data?.length && (
        <Table aria-label="Códigos de ingreso">
          <thead><tr><Th className="w-20">Código</Th><Th>Nombre</Th><Th className="w-24 text-right">Tasa %</Th><Th className="w-24">Estado</Th><Th className="w-28" /></tr></thead>
          <tbody>
            {list.data.map((c) => (
              <tr key={c.code}>
                <Td className="font-mono">{c.code}</Td><Td>{c.name}</Td><Td className="text-right tabular-nums">{c.rate}</Td><Td>{c.isActive ? 'Activo' : 'Inactivo'}</Td>
                <Td className="text-right">{editable && <Button size="sm" onClick={() => open(c, false)}>Modificar</Button>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog open={edit !== null} title={edit?.isNew ? 'Agregar código de ingreso' : 'Modificar código de ingreso'} onClose={() => setEdit(null)}
        footer={<><Button onClick={() => setEdit(null)}>Cancelar</Button><Button variant="primary" disabled={save.isPending} onClick={() => void go()}>Guardar</Button></>}>
        {edit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Código"><Input value={edit.row.code} maxLength={2} readOnly={!edit.isNew} onChange={(e) => change({ code: e.target.value })} /></Field>
            <Field label="Tasa %"><Input value={edit.row.rate} inputMode="decimal" onChange={(e) => change({ rate: e.target.value.trim() })} /></Field>
            <Field label="Nombre" className="sm:col-span-2"><Input value={edit.row.name} maxLength={100} onChange={(e) => change({ name: e.target.value })} /></Field>
            <Checkbox label="Activo" checked={edit.row.isActive} onChange={(e) => change({ isActive: e.target.checked })} />
            {save.error != null && <div className="sm:col-span-2"><Alert>{errorMessage(save.error)}</Alert></div>}
          </div>
        )}
      </Dialog>
    </section>
  )
}
