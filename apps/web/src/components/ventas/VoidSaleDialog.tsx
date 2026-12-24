'use client'

import { useState } from 'react'
import { VOID_KINDS, type SaleDocument, type SaleSummary } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { formatDate, formatMoney } from '@/lib/format'
import { useApi, useApiMutation } from '@/lib/use-api'
import { Field, Select } from '@/components/ui/form'
import { ReasonDialog } from '@/components/ui/reason-dialog'
import { SALES } from './use-sales'

// Voids the sale. When Hacienda already accepted it, asks what the event needs.
export function VoidSaleDialog({ doc, onClose }: { doc: SaleDocument; onClose: () => void }) {
  const accepted = doc.dte?.state === 'aceptado'
  const [kind, setKind] = useState<'1' | '2' | '3'>('2')
  const [replacementId, setReplacementId] = useState('')
  const needs = accepted && kind !== '2' && doc.type !== 'NC'
  const others = useApi<SaleSummary[]>(`${SALES}/documents`, { type: doc.type, status: 'emitido', from: doc.date, limit: 100 }, { enabled: needs })
  const act = useApiMutation((reason: string) => apiFetch(`${SALES}/documents/${doc.id}/void`, { json: { reason, kind, replacementId: needs ? replacementId || null : null } }))
  return (
    <ReasonDialog title={`Anular ${doc.number}`} onClose={onClose} onConfirm={(reason) => act.mutateAsync(reason)}
      note="Se devuelve el producto al inventario al mismo costo, y se deshacen la partida, el saldo del cliente y el registro de IVA.">
      {accepted && (
        <>
          <Field label="Qué se informa a Hacienda">
            <Select value={kind} onChange={(e) => setKind(e.target.value as '1')}>{Object.entries(VOID_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
          </Field>
          {needs && (
            <Field label="Documento que lo reemplaza" hint="Emita antes el documento correcto y espere a que Hacienda lo acepte.">
              <Select value={replacementId} onChange={(e) => setReplacementId(e.target.value)}>
                <option value="">Elija…</option>
                {(others.data ?? []).filter((x) => x.id !== doc.id && x.dteState === 'aceptado').map((x) => <option key={x.id} value={x.id}>{x.number} · {formatDate(x.date)} · {x.customerName} · {formatMoney(x.total)}</option>)}
              </Select>
            </Field>
          )}
        </>
      )}
    </ReasonDialog>
  )
}
