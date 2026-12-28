'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import type { RunDetail } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { usePermissions } from '@/lib/permissions'
import { Button, cx } from '@/components/ui/button'
import { Alert, ConfirmDialog } from '@/components/ui/feedback'
import { PAY_API, usePayMutation, useSeesSalaries } from '../use-payroll'
import { FieldsDialog } from '../FieldsDialog'
import { EntryDialog } from './EntryDialog'

type Ask = 'close' | 'reopen' | 'void' | 'entry'
const STEPS = ['Digitar novedades', 'Calcular', 'Revisar y cerrar', 'Generar partida']
const doneSteps = (r: RunDetail) => ({ borrador: 1, calculada: 2, cerrada: r.isPosted ? 4 : 3, anulada: 0 })[r.status]

// Where the payroll is and the button for what follows.
export function RunSteps({ run, onBusy }: { run: RunDetail; onBusy: (open: boolean) => void }) {
  const { can } = usePermissions()
  const sees = useSeesSalaries()
  const [ask, setAskState] = useState<Ask | null>(null)
  const act = usePayMutation((v: { action: 'calculate' | 'close' | 'reopen' | 'void'; reason?: string }) =>
    apiFetch(`${PAY_API}/runs/${run.id}/${v.action}`, { json: { reason: v.reason } }))
  const setAsk = (a: Ask | null) => { act.reset(); setAskState(a); onBusy(a !== null) }
  if (run.status === 'anulada') return null

  const done = doneSteps(run)
  const open = run.status !== 'cerrada'
  const entry = can('pay.run.post') && sees
  return (
    <div className="mb-4 flex flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === done ? 'step' : undefined} className={cx('flex items-center gap-1.5', i < done ? 'text-green-800' : i === done ? 'font-semibold text-gray-900' : 'text-gray-500')}>
            <span className={cx('flex h-5 w-5 items-center justify-center rounded-full border text-xs', i < done ? 'border-green-700 bg-green-700 text-white' : 'border-gray-400')}>
              {i < done ? <Check size={12} aria-label="Hecho" /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {open && can('pay.run.capture') && (
          <Button variant={run.status === 'borrador' ? 'primary' : 'secondary'} disabled={act.isPending} onClick={() => act.mutate({ action: 'calculate' })}>
            {act.isPending && !ask ? 'Calculando…' : run.status === 'borrador' ? 'Calcular' : 'Calcular de nuevo'}
          </Button>
        )}
        {run.status === 'calculada' && can('pay.run.close') && <Button variant="primary" onClick={() => setAsk('close')}>Cerrar planilla</Button>}
        {run.status === 'cerrada' && !run.isPosted && entry && <Button variant="primary" onClick={() => setAsk('entry')}>Generar partida</Button>}
        {run.entry && <span className="self-center text-sm text-gray-700">Partida {run.entry.number} del mes {run.entry.period}</span>}
        {run.status === 'cerrada' && can('pay.run.reopen') && <Button onClick={() => setAsk('reopen')}>Reabrir</Button>}
        {open && can('pay.run.void') && <Button variant="danger" onClick={() => setAsk('void')}>Anular</Button>}
      </div>
      {act.error != null && !ask && <Alert>{errorMessage(act.error)}</Alert>}

      <ConfirmDialog
        open={ask === 'close'} title="Cerrar planilla" confirmLabel="Cerrar planilla" onClose={() => setAsk(null)}
        onConfirm={() => !act.isPending && act.mutate({ action: 'close' }, { onSuccess: () => setAsk(null) })}
        message={
          <>
            Después de cerrarla ya no se puede modificar, y sus montos cuentan para los límites, la renta y los préstamos de las siguientes.
            {run.severance && ' El empleado quedará retirado.'}
            {act.error != null && <span className="mt-2 block text-red-700">{errorMessage(act.error)}</span>}
          </>
        }
      />
      {(ask === 'reopen' || ask === 'void') && (
        <FieldsDialog
          title={ask === 'reopen' ? 'Reabrir planilla' : 'Anular planilla'} saveLabel={ask === 'reopen' ? 'Reabrir' : 'Anular'}
          initial={{ reason: '' }} saving={act.isPending} error={act.error} onClose={() => setAsk(null)}
          fields={[{ key: 'reason', label: 'Motivo', kind: 'text', maxLength: 200, required: true, span: 3, hint: 'Al menos 10 letras. Queda en la bitácora.' }]}
          onSave={async (v) => { await act.mutateAsync({ action: ask, reason: String(v.reason) }); setAsk(null) }}
        >
          {ask === 'reopen' && run.isPosted && <Alert kind="warning">También se anulará su partida contable. Al cerrar de nuevo deberá generarla otra vez.</Alert>}
        </FieldsDialog>
      )}
      {ask === 'entry' && <EntryDialog runId={run.id} onClose={() => setAsk(null)} />}
    </div>
  )
}
