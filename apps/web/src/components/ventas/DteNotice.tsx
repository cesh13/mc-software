import type { DteStatus } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { DteBadge } from './DteBadge'

const time = (iso: string) => `${formatDate(new Date(Date.parse(iso) - 6 * 3600_000).toISOString())} ${new Date(Date.parse(iso) - 6 * 3600_000).toISOString().slice(11, 16)}`

// What Hacienda said and what to do about it.
export function DteNotice({ dte, correcting, error, onCorrect }: { dte: DteStatus; correcting: boolean; error: unknown; onCorrect?: () => void }) {
  const waiting = ['pendiente', 'firmado', 'enviado'].includes(dte.state)
  return (
    <div className="mb-3 flex flex-col gap-2 text-sm">
      <p className="flex flex-wrap items-center gap-2"><span className="text-gray-600">Factura electrónica:</span><DteBadge state={dte.state} />
        {dte.environment === 'simulado' && <span className="text-xs text-gray-500">Servicio simulado: no se envía nada a Hacienda ni tiene validez fiscal.</span>}
        {dte.environment === 'pruebas' && <span className="text-xs text-gray-500">Ambiente de pruebas: sin validez fiscal.</span>}
      </p>
      {waiting && <Alert kind="info">La venta ya está grabada. El sistema sigue intentando el envío solo; no la repita.</Alert>}
      {dte.state === 'contingencia' && <Alert kind="warning">Emitido en contingencia. Se enviará al salir de ella.</Alert>}
      {dte.rejection && (
        <Alert kind={dte.state === 'rechazado' ? 'error' : 'warning'}>
          <p>{dte.rejection.message}</p>
          {dte.state === 'rechazado' && (
            <>
              <p className="mt-1">Corrija los datos en la ficha del cliente y vuelva a enviarlo: conserva sus números. Si el error está en precios o productos, anúlelo y emita otro.{dte.correctBy && ` Hacienda lo recibe corregido hasta el ${time(dte.correctBy)}.`}</p>
              {onCorrect && <Button size="sm" className="mt-2" disabled={correcting} onClick={onCorrect}>{correcting ? 'Enviando…' : 'Tomar los datos del cliente y reenviar'}</Button>}
            </>
          )}
        </Alert>
      )}
      {error != null && <Alert>{errorMessage(error)}</Alert>}
    </div>
  )
}
