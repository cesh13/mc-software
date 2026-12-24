'use client'

import { useState } from 'react'
import { errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { useBudgetMutations, yearPeriod } from './use-budget'

// Fills the year on screen from another year's budget or real movement.
export function BudgetCopyDialog({ year, hasBudget, onClose }: { year: number; hasBudget: boolean; onClose: () => void }) {
  const { copy } = useBudgetMutations()
  const [source, setSource] = useState<'presupuesto' | 'real'>('real')
  const [from, setFrom] = useState(String(year - 1))
  const [percent, setPercent] = useState('0')
  const [replace, setReplace] = useState(false)
  const ready = /^\d{4}$/.test(from) && /^-?\d{1,3}(\.\d{1,2})?$/.test(percent.trim()) && (!hasBudget || replace) && !copy.isPending

  return (
    <Dialog
      open
      title={`Llenar el presupuesto de ${year}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={() => copy.mutate(
              { period: yearPeriod(year), fromPeriod: yearPeriod(Number(from)), source, percent: percent.trim(), replace },
              { onSuccess: onClose },
            )}
          >
            Copiar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Copiar">
            <Select autoFocus value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
              <option value="real">Lo real (ingresos y gastos)</option>
              <option value="presupuesto">El presupuesto</option>
            </Select>
          </Field>
          <Field label="Del año"><Input inputMode="numeric" maxLength={4} value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Aumentar %" hint="Use - para disminuir"><Input value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-gray-600">Cada mes se copia a su mismo mes; después puede ajustar cuenta por cuenta.</p>
        {hasBudget && (
          <>
            <Alert kind="warning">{year} ya tiene presupuesto. Copiar lo sustituye por completo; el anterior queda en la bitácora.</Alert>
            <Checkbox label={`Reemplazar el presupuesto de ${year}`} checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          </>
        )}
        {copy.error && <Alert>{errorMessage(copy.error)}</Alert>}
      </div>
    </Dialog>
  )
}
