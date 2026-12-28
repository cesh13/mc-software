'use client'

import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Paperclip, X } from 'lucide-react'
import { FILE_MAX_BYTES, FILE_TYPES, type StoredFile } from '@accounting/shared'
import { apiFetch, errorMessage, qs } from '@/lib/api'
import { apiRaw, downloadFile } from '@/lib/download'
import { useEmpresa } from '@/lib/empresa'
import { formatDate } from '@/lib/format'
import { Button } from './button'
import { Alert, ConfirmDialog } from './feedback'

const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(',')
const sizeLabel = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

// Files attached to one record. The entity must be declared in the module's
// manifest (`attachments`); the API checks the permissions again.
export function Attachments({ entity, entityId, canEdit }: { entity: string; entityId: string; canEdit: boolean }) {
  const { empresa } = useEmpresa()
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [removing, setRemoving] = useState<StoredFile | null>(null)
  const key = ['files', empresa.id, entity, entityId]
  const files = useQuery<StoredFile[]>({ queryKey: key, queryFn: () => apiFetch(`/api/files${qs({ entity, entityId })}`) })
  const done = () => qc.invalidateQueries({ queryKey: key })

  const upload = useMutation({
    mutationFn: async (list: File[]) => {
      for (const file of list) {
        if (file.size > FILE_MAX_BYTES) throw new Error(`${file.name} pasa de ${FILE_MAX_BYTES / 1024 / 1024} MB.`)
        const body = new FormData()
        body.set('file', file)
        await apiRaw(`/api/files${qs({ entity, entityId })}`, { method: 'POST', body })
      }
    },
    onSettled: done,
  })
  const download = useMutation({ mutationFn: (f: StoredFile) => downloadFile(`/api/files/${f.id}/content`, f.name) })
  const remove = useMutation({
    mutationFn: (f: StoredFile) => apiFetch(`/api/files/${f.id}/void`, { method: 'POST' }),
    onSettled: done,
  })
  const error = upload.error ?? download.error ?? remove.error ?? files.error

  return (
    <section aria-label="Adjuntos" className="rounded-md border border-gray-200 bg-white p-3 print:hidden">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
          <Paperclip size={14} /> Adjuntos {files.data?.length ? `(${files.data.length})` : ''}
        </h2>
        {canEdit && (
          <>
            <input
              ref={input} type="file" multiple hidden accept={ACCEPT} aria-label="Archivos para adjuntar"
              onChange={(e) => {
                const list = [...(e.target.files ?? [])]
                e.target.value = ''
                if (list.length) upload.mutate(list)
              }}
            />
            <Button size="sm" disabled={upload.isPending} title="PDF, imágenes, Excel, Word y otros, hasta 15 MB" onClick={() => input.current?.click()}>
              {upload.isPending ? 'Subiendo…' : 'Adjuntar archivo'}
            </Button>
          </>
        )}
      </div>
      {error && <div className="mt-2"><Alert>{errorMessage(error)}</Alert></div>}
      {files.data?.length === 0 && <p className="mt-1 text-sm text-gray-500">Sin archivos adjuntos.</p>}
      <ul className="mt-1 divide-y divide-gray-100">
        {files.data?.map((f) => (
          <li key={f.id} className="flex items-center gap-2 py-1 text-sm">
            <button type="button" className="flex min-w-0 items-center gap-1.5 text-blue-700 hover:underline" onClick={() => download.mutate(f)}>
              <Download size={13} className="shrink-0" /> <span className="truncate">{f.name}</span>
            </button>
            <span className="ml-auto whitespace-nowrap text-xs text-gray-500">
              {sizeLabel(f.size)} · {f.createdByName ?? f.createdBy} · {formatDate(f.createdAt)}
            </span>
            {canEdit && (
              <button type="button" aria-label={`Quitar ${f.name}`} title="Quitar" className="rounded p-1 text-gray-500 hover:bg-gray-100" onClick={() => setRemoving(f)}>
                <X size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!removing} danger title="Quitar adjunto" confirmLabel="Quitar"
        message={`¿Desea quitar ${removing?.name ?? ''}? Queda anotado en la bitácora.`}
        onConfirm={() => { if (removing) remove.mutate(removing); setRemoving(null) }}
        onClose={() => setRemoving(null)}
      />
    </section>
  )
}
