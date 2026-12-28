'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { allFindings, applyBlockers, type MigrationRun } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { useApplyRun, useDecisions, useRuns } from './use-migration'

// Last step of a trial: import it into the real data, once nothing blocks it.
export function ApplyPanel({ trial }: { trial: MigrationRun }) {
  const router = useRouter()
  const decisions = useDecisions()
  const runs = useRuns()
  const apply = useApplyRun()
  const [confirming, setConfirming] = useState(false)
  if (trial.mode !== 'prueba' || trial.status !== 'ok' || !decisions.data || !runs.data) return null

  const applied = runs.data.find((r) => r.trialId === trial.id && r.status === 'ok')
  if (applied) {
    return (
      <Alert kind="success">
        Esta prueba ya se aplicó. <Link className="font-medium underline" href={`/migracion?run=${applied.id}`}>Ver la importación</Link>
      </Alert>
    )
  }
  const pending = applyBlockers(allFindings(trial), new Map(decisions.data.map((d) => [d.key, d.decision])))
  const blocking = pending.filter((f) => f.severity === 'bloquea').length
  const start = () => apply.mutate(trial.id, {
    onSuccess: (r) => {
      setConfirming(false)
      router.push(`/migracion?run=${r.id}`)
      document.querySelector('main')?.scrollTo(0, 0) // the outcome is shown at the top
      window.scrollTo(0, 0)
    },
  })

  return (
    <section className="flex flex-col gap-2 rounded-md border border-blue-200 bg-blue-50 p-3">
      <h3 className="font-semibold text-gray-900">Aplicar a los datos reales</h3>
      {pending.length > 0 ? (
        <p className="text-sm text-gray-700">
          Todavía no se puede:
          {blocking > 0 && ` ${blocking} hallazgos bloquean y hay que resolverlos en el sistema anterior.`}
          {pending.length > blocking && ` ${pending.length - blocking} hallazgos por decidir necesitan la decisión “Aceptar tal cual”.`}
        </p>
      ) : (
        <p className="text-sm text-gray-700">Todos los hallazgos están resueltos. Antes de importar se hace un respaldo.</p>
      )}
      <div><Button variant="primary" disabled={pending.length > 0} onClick={() => setConfirming(true)}>Aplicar</Button></div>
      <Dialog
        open={confirming} title="Aplicar la importación" onClose={() => setConfirming(false)}
        footer={(
          <>
            <Button onClick={() => setConfirming(false)}>Cancelar</Button>
            <Button variant="danger" disabled={apply.isPending} onClick={start}>Aplicar a los datos reales</Button>
          </>
        )}
      >
        <div className="flex flex-col gap-3 text-sm text-gray-700">
          <p>Se importará <span className="break-all font-mono text-xs">{trial.root}</span> a los datos reales.</p>
          <ul className="list-disc pl-5">
            <li>Primero se hace un respaldo. Si no se puede hacer, no se importa.</li>
            <li>Entra todo o nada: si algo falla, los datos quedan como estaban.</li>
            <li>Mientras se importa, el sistema no responde a los demás usuarios.</li>
          </ul>
          {trial.options.replace && <Alert kind="warning">Se borrará la importación anterior de esta empresa y se cargará de nuevo.</Alert>}
          {apply.error && <Alert>{errorMessage(apply.error)}</Alert>}
        </div>
      </Dialog>
    </section>
  )
}
