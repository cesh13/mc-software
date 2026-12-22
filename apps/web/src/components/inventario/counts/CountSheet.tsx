'use client'

import { useState } from 'react'
import { INV_COUNT_STATUS_LABELS, type CountLinesInput } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { openPrintPreview } from '@/lib/print'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox } from '@/components/ui/form'
import { ActionToolbar } from '@/components/ui/toolbar'
import { DocumentView } from '../DocumentView'
import { parseQtyInput } from '../format'
import { AddCountLine } from './AddCountLine'
import { CountGrid } from './CountGrid'
import { useCount, useCountActions } from './use-counts'

type Ask = 'approve' | 'discard' | 'leave'

// One count: capture, compare, print the list to count, approve.
export function CountSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const query = useCount(id)
  const { save, close } = useCountActions(id)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [blind, setBlind] = useState(false)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [docId, setDocId] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const c = query.data
  const editable = c?.status === 'abierta' && can('inv.count.capture')
  const dirty = Object.keys(drafts).length > 0
  const busy = save.isPending || close.isPending

  async function send(lines: CountLinesInput['lines']): Promise<boolean> {
    setLocalError(null)
    try {
      await save.mutateAsync(lines)
      return true
    } catch {
      return false // Shown below.
    }
  }

  async function saveDrafts() {
    if (!c || busy) return
    const lines: CountLinesInput['lines'] = []
    for (const l of c.lines) {
      const text = drafts[l.id]
      if (text === undefined) continue
      const countedQty = text.trim() === '' ? null : parseQtyInput(text)
      if (text.trim() !== '' && countedQty === null) return setLocalError(`${l.itemCode}: cantidad inválida (${text}).`)
      lines.push({ id: l.id, itemId: l.itemId, countedQty })
    }
    const sent = drafts
    if (!(await send(lines))) return
    // Keep what was typed while saving.
    setDrafts((cur) => Object.fromEntries(Object.entries(cur).filter(([k, v]) => sent[k] !== v)))
  }

  async function confirm() {
    if (ask === 'leave') return onClose()
    const how = ask as 'approve' | 'discard'
    setAsk(null)
    setLocalError(null)
    try {
      await close.mutateAsync(how)
      setDrafts({})
    } catch {
      // Shown below.
    }
  }

  if (docId) return <DocumentView id={docId} onClose={() => setDocId(null)} />
  const pending = c?.lines.filter((l) => l.countedQty === null).length ?? 0
  const error = localError ?? (save.error ?? close.error ?? query.error ? errorMessage(save.error ?? close.error ?? query.error) : null)
  const subtitle = c ? `Bodega ${c.warehouseCode} - ${c.warehouseName} · ${formatDate(c.date)} · ${INV_COUNT_STATUS_LABELS[c.status]}` : empresa.name
  return (
    <div>
      <p className="hidden text-lg font-semibold print:block">{empresa.name}</p>
      <PageHeader title={c ? `Toma física ${c.number}` : 'Toma física'} subtitle={subtitle} />
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <ActionToolbar shortcuts={!ask} actions={{
          grabar: editable && dirty && !busy ? () => void saveDrafts() : undefined,
          cancelar: () => (dirty ? setAsk('leave') : onClose()), imprimir: openPrintPreview,
        }} />
        <Checkbox label="Ocultar existencia y diferencia (conteo a ciegas)" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
        {c?.status === 'abierta' && can('inv.count.approve') && (
          <Button variant="primary" disabled={dirty || busy} title={dirty ? 'Grabe primero lo contado' : undefined} onClick={() => setAsk('approve')}>Aprobar y ajustar</Button>
        )}
        {editable && <Button variant="danger" disabled={busy} onClick={() => setAsk('discard')}>Descartar</Button>}
      </div>
      {query.isLoading && <Loading />}
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {c?.notes && <p className="mb-2 text-sm">{c.notes}</p>}
      {c?.status === 'aprobada' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm print:hidden">
          {!c.inDocument && !c.outDocument && 'Sin diferencias: no se generaron movimientos.'}
          {c.inDocument && <Button size="sm" onClick={() => setDocId(c.inDocument!.id)}>Sobrantes: {c.inDocument.typeCode} {c.inDocument.number}</Button>}
          {c.outDocument && <Button size="sm" onClick={() => setDocId(c.outDocument!.id)}>Faltantes: {c.outDocument.typeCode} {c.outDocument.number}</Button>}
        </div>
      )}
      {c?.lines.length === 0 && <p className="py-4 text-sm text-gray-500">No hay productos con existencia en la bodega a esa fecha.</p>}
      {!!c?.lines.length && (
        <CountGrid lines={c.lines} drafts={drafts} editable={editable} blind={blind} onType={(k, text) => setDrafts((cur) => ({ ...cur, [k]: text }))} />
      )}
      {editable && <AddCountLine busy={busy} onAdd={(line) => send([line])} onError={setLocalError} />}
      <ConfirmDialog
        open={ask !== null} danger={ask !== 'approve'}
        title={ask === 'approve' ? 'Aprobar toma física' : ask === 'discard' ? 'Descartar toma física' : 'Salir sin grabar'}
        confirmLabel={ask === 'approve' ? 'Aprobar' : ask === 'discard' ? 'Descartar' : 'Salir'}
        message={
          ask === 'approve' ? `Se grabará una entrada por los sobrantes y una salida por los faltantes, con fecha ${formatDate(c?.date)}.${pending ? ` Hay ${pending} ${pending === 1 ? 'línea sin contar: no se ajusta' : 'líneas sin contar: no se ajustan'}.` : ''}`
            : ask === 'discard' ? 'La toma física quedará descartada y no se podrá seguir contando. Las existencias no cambian.'
              : 'Hay cantidades sin grabar que se perderán.'
        }
        onConfirm={() => void confirm()} onClose={() => setAsk(null)}
      />
    </div>
  )
}
