'use client'

import { useRef, useState } from 'react'
import { periodLabel, type DteDraft, type TaxAmountKey, type TaxEntry } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, ConfirmDialog, Loading, PageHeader } from '@/components/ui/feedback'
import { ActionToolbar, type ToolbarHandlers } from '@/components/ui/toolbar'
import { AmountFields } from './AmountFields'
import { draftOf, draftOfValues, emptyDraft, toInput, totalOf, withAmount, type Draft } from './draft'
import { EntryFields, NUMBER_FIELD } from './EntryFields'
import { readJsonFile, startDate } from './files'
import { KINDS, type Kind } from './kinds'
import { TAX_API, useSuggestion, useTaxMutation, useTaxQuery } from './use-tax'
import { VoidDialog } from './VoidDialog'

type Props = { kind: Kind; period: string; ids: string[]; id: string | null; onOpen: (id: string | 'new') => void; onClose: () => void }

export function EntryEditor(p: Props) {
  const entry = useTaxQuery<TaxEntry>(`/entries/${p.id}`, {}, p.id !== null)
  if (p.id === null) return <Editor key="new" {...p} entry={null} />
  if (entry.error != null) return <Alert>{errorMessage(entry.error)}</Alert>
  return entry.data ? <Editor key={p.id} {...p} entry={entry.data} /> : <Loading />
}

const OWN = ['manual', 'archivo', 'importado']

// One document, as in the old screens: it opens for reading; Modificar unlocks it.
function Editor({ kind, period, ids, entry, onOpen, onClose }: Props & { entry: TaxEntry | null }) {
  const info = KINDS[kind]
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const initial = () => (entry ? draftOf(entry) : emptyDraft(kind, startDate(period)))
  const [d, setDraft] = useState<Draft>(initial)
  const [dirty, setDirty] = useState(false)
  const [editing, setEditing] = useState(entry === null)
  const [asking, setAsking] = useState<'void' | 'leave' | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [saved, setSaved] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const suggestion = useSuggestion(d.documentDate, d.partyId ?? undefined)
  const save = useTaxMutation((v: Draft) => entry
    ? apiFetch<TaxEntry>(`${TAX_API}/entries/${entry.id}`, { method: 'PUT', json: toInput(kind, v, entry.period) })
    : apiFetch<TaxEntry>(`${TAX_API}/entries`, { json: toInput(kind, v, period) }))
  const read = useTaxMutation(async (f: File) => apiFetch<DteDraft>(`${TAX_API}/entries/read-dte`, { json: { period, document: await readJsonFile(f) } }))

  const set = (next: Draft) => { setDraft(next); setDirty(true) }
  // The classification used the last time with this supplier, while nothing was chosen.
  const last = info.book === 'compras' ? suggestion.data?.classification : null
  const blankClass = !d.costClass && !d.sector && !d.costType
  const reset = () => { setDraft(initial()); setDirty(false); setWarnings([]); save.reset(); read.reset() }

  async function onSave() {
    if (save.isPending) return
    try {
      const e = await save.mutateAsync(d)
      if (entry) { setDraft(draftOf(e)); setEditing(false); setDirty(false) }
      else {
        // Ready for the next document of the pile, keeping date, type and class.
        setDraft({ ...emptyDraft(kind, d.documentDate), typeCode: d.typeCode, documentClass: d.documentClass })
        setDirty(false); setWarnings([]); setSaved((n) => n + 1)
        document.getElementById(NUMBER_FIELD)?.focus()
      }
    } catch { /* shown below */ }
  }
  async function onFile(f: File | undefined) {
    if (!f) return
    try {
      const r = await read.mutateAsync(f)
      if (r.values.book !== info.book) return setWarnings([`Ese documento va en el libro de ${KINDS[kind].book === 'compras' ? 'ventas' : 'compras'}. Ábralo desde esa pantalla.`])
      set(draftOfValues(r.values))
      setWarnings(r.warnings)
    } catch { /* shown below */ }
  }
  const cancel = () => {
    if (dirty) return setAsking('leave')
    if (entry && editing) return setEditing(false)
    onClose()
  }
  const at = entry ? ids.indexOf(entry.id) : -1
  const go = (n: number) => { const to = ids[n]; return at >= 0 && to ? () => onOpen(to) : undefined }
  const own = !!entry && OWN.includes(entry.sourceModule) && entry.status === 'activo'
  const actions: ToolbarHandlers = editing
    ? { grabar: save.isPending ? undefined : () => void onSave(), cancelar: cancel }
    : {
      anterior: go(at - 1), siguiente: go(at + 1), modificar: own && can('tax.entry.update') ? () => setEditing(true) : undefined,
      anular: own && can('tax.entry.void') ? () => setAsking('void') : undefined,
      agregar: can('tax.entry.create') ? () => onOpen('new') : undefined, buscar: onClose, cancelar: onClose,
    }
  return (
    <div>
      <PageHeader title={info.title} subtitle={`${empresa.name} · ${periodLabel(entry?.period ?? period)}`} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <ActionToolbar actions={actions} shortcuts={asking === null} />
        {entry === null && kind !== 'renta' && (
          <>
            <Button disabled={read.isPending} onClick={() => file.current?.click()}>Leer JSON…</Button>
            <input ref={file} type="file" accept=".json,application/json" className="hidden" aria-label="Archivo JSON del documento"
              onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          </>
        )}
        {editing && !entry && last && blankClass && (
          <Button onClick={() => set({
            ...d, operationType: last.operationType ?? '', costClass: last.costClass ?? '', sector: last.sector ?? '', costType: last.costType ?? '',
          })}>Clasificar como la última vez</Button>
        )}
      </div>
      <div className="mb-3 flex flex-col gap-2">
        {(save.error ?? read.error) != null && <Alert>{errorMessage(save.error ?? read.error)}</Alert>}
        {warnings.length > 0 && <Alert kind="warning">{warnings.map((w) => <p key={w}>{w}</p>)}</Alert>}
        {saved > 0 && !dirty && <Alert kind="success">Documento grabado. Puede escribir el siguiente ({saved} en esta sesión).</Alert>}
        {entry?.status === 'anulado' && <Alert kind="warning">Documento anulado: {entry.voidReason}</Alert>}
        {entry && !OWN.includes(entry.sourceModule) && <Alert kind="info">Este documento viene de otro módulo. Para cambiarlo o anularlo, hágalo en el documento de origen.</Alert>}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
        <EntryFields kind={kind} d={d} set={set} readOnly={!editing} />
        <AmountFields kind={kind} amounts={d.amounts} total={totalOf(kind, d)} readOnly={!editing}
          onChange={(key: TaxAmountKey, v) => set(withAmount(d, key, v, suggestion.data?.rates, d.party.party?.isLargeTaxpayer ?? suggestion.data?.partyIsLarge ?? false))} />
      </div>
      {entry && <VoidDialog open={asking === 'void'} entry={entry} onClose={() => setAsking(null)} onDone={onClose} />}
      <ConfirmDialog open={asking === 'leave'} title="Salir sin grabar" message="Los cambios de este documento se perderán." confirmLabel="Salir sin grabar" danger
        onClose={() => setAsking(null)} onConfirm={() => { setAsking(null); reset(); if (entry) setEditing(false); else onClose() }} />
    </div>
  )
}
