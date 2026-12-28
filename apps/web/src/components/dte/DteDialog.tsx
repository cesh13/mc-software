'use client'

import { DTE_TYPE_LABELS } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { formatDate, formatMoney } from '@/lib/format'
import { usePermissions } from '@/lib/permissions'
import { useApi, useApiMutation } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Item } from '@/components/ui/reason-dialog'
import { Table, Td, Th } from '@/components/ui/table'
import { DteBadge } from '@/components/ventas/DteBadge'
import { DTE, localTime, type DteDetail } from './use-dte'

const ACTIONS: Record<string, string> = { envio: 'Envío', consulta: 'Consulta', invalidacion: 'Invalidación', contingencia: 'Contingencia' }
const OUTCOMES: Record<string, string> = { aceptado: 'Aceptado', rechazado: 'Rechazado', no_existe: 'No lo ha recibido', sin_respuesta: 'Sin respuesta' }

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DteDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = usePermissions()
  const doc = useApi<DteDetail>(`${DTE}/documents/${id}`)
  const act = useApiMutation((what: 'send' | 'reconcile' | 'retry-invalidation') => apiFetch(`${DTE}/documents/${id}/${what}`, { json: {} }))
  const d = doc.data
  const retry = can('dte.document.retry')
  const waiting = d && ['pendiente', 'firmado', 'enviado', 'invalidacion_pendiente'].includes(d.state)
  return (
    <Dialog open wide title={d ? DTE_TYPE_LABELS[d.type] : 'Documento electrónico'} onClose={onClose} footer={
      <>
        <Button onClick={onClose}>Cerrar (Esc)</Button>
        {d && <Button onClick={() => download(`${d.generationCode}.json`, JSON.stringify({ ...d.json, firmaElectronica: d.signed, selloRecibido: d.seal }, null, 2), 'application/json')}>Descargar JSON</Button>}
        {d && retry && d.state === 'enviado' && <Button disabled={act.isPending} onClick={() => act.mutate('reconcile')}>Consultar en Hacienda</Button>}
        {d && retry && d.state === 'invalidacion_pendiente' && d.rejection && <Button disabled={act.isPending} onClick={() => act.mutate('retry-invalidation')}>Volver a invalidar</Button>}
        {waiting && retry && <Button variant="primary" disabled={act.isPending} onClick={() => act.mutate('send')}>{act.isPending ? 'Enviando…' : 'Enviar ahora'}</Button>}
      </>
    }>
      {doc.isLoading && <Loading />}
      {(act.error ?? doc.error) != null && <div className="mb-3"><Alert>{errorMessage(act.error ?? doc.error)}</Alert></div>}
      {d && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm"><DteBadge state={d.state} />{d.environment !== 'produccion' && <span className="text-xs text-gray-600">Sin validez fiscal ({d.environment}).</span>}</div>
          {d.rejection && <Alert>{d.rejection.message}{d.state === 'rechazado' && ` Se corrige desde Facturación${d.correctBy ? `, hasta el ${localTime(d.correctBy)}` : ''}.`}</Alert>}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <Item label="Cliente">{d.receptorName ?? 'Consumidor final'}</Item><Item label="Total">{formatMoney(d.total)}</Item>
            <Item label="Número de control"><span className="break-all font-mono text-xs">{d.controlNo}</span></Item>
            <Item label="Código de generación"><span className="break-all font-mono text-xs">{d.generationCode}</span></Item>
            <Item label="Sello de recepción"><span className="break-all font-mono text-xs">{d.seal ?? 'Pendiente'}</span></Item>
            <Item label="Establecimiento">{d.establishment}</Item>
            {d.acceptedAt && <Item label="Recibido por Hacienda">{localTime(d.acceptedAt)}</Item>}
            {d.invalidateUntil && <Item label="Se puede invalidar hasta">{formatDate(d.invalidateUntil)}</Item>}
            {waiting && d.nextAttemptAt && <Item label="Próximo intento">{localTime(d.nextAttemptAt)}</Item>}
          </dl>
          {d.attemptLog.length > 0 && (
            <Table aria-label="Comunicación con Hacienda">
              <thead><tr><Th className="w-32">Cuándo</Th><Th className="w-28">Qué</Th><Th className="w-32">Resultado</Th><Th>Respuesta</Th></tr></thead>
              <tbody>{d.attemptLog.map((a) => <tr key={a.id}><Td>{localTime(a.at)}</Td><Td>{ACTIONS[a.action] ?? a.action}</Td><Td>{OUTCOMES[a.outcome] ?? a.outcome}</Td><Td>{[a.code, a.message].filter(Boolean).join(' · ')}</Td></tr>)}</tbody>
            </Table>
          )}
        </div>
      )}
    </Dialog>
  )
}
