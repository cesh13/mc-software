'use client'

import type { GlImportResult } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { Alert } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import type { ImportKind } from './formats'

const SHOWN = 100
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Outcome of a review or of an import: the problems by row, or what was (or will be) saved.
export function ImportResultPanel({ kind, result }: { kind: ImportKind; result: GlImportResult }) {
  if (result.problems.length > 0) {
    return (
      <div className="flex flex-col gap-2">
        <Alert>
          No se importó nada: hay {plural(result.problems.length, 'problema', 'problemas')} en el archivo. Corríjalo y vuelva a revisarlo.
        </Alert>
        <Table>
          <thead><tr><Th className="w-24">Fila</Th><Th>Problema</Th></tr></thead>
          <tbody>
            {result.problems.slice(0, SHOWN).map((p, i) => <tr key={i}><Td className="tabular-nums">{p.row}</Td><Td>{p.message}</Td></tr>)}
          </tbody>
        </Table>
        {result.problems.length > SHOWN && <p className="text-xs text-gray-500">Se muestran los primeros {SHOWN}.</p>}
      </div>
    )
  }
  const entries = result.entries ?? []
  const drafts = entries.filter((e) => e.draft).length
  const parts = kind === 'chart'
    ? [
        plural(result.created ?? 0, 'cuenta nueva', 'cuentas nuevas'),
        ...(result.updated ? [plural(result.updated, 'cambia de nombre', 'cambian de nombre')] : []),
        ...(result.skipped ? [plural(result.skipped, 'ya existe y no cambia', 'ya existen y no cambian')] : []),
      ]
    : [plural(entries.length, 'partida', 'partidas'), ...(drafts ? [`${drafts} no ${drafts === 1 ? 'cuadra y queda' : 'cuadran y quedan'} como borrador`] : [])]
  return (
    <div className="flex flex-col gap-2">
      <Alert kind={result.dryRun ? 'info' : 'success'}>
        {result.dryRun ? `Todo correcto: ${parts.join('; ')}. Presione Importar para grabar.` : `Importación terminada: ${parts.join('; ')}.`}
      </Alert>
      {entries.length > 0 && (
        <Table>
          <thead>
            <tr><Th>Tipo</Th><Th>Número</Th><Th>Fecha</Th><Th>Concepto</Th><Th className="text-right">Líneas</Th><Th className="text-right">Cargos</Th><Th>Estado</Th></tr>
          </thead>
          <tbody>
            {entries.slice(0, SHOWN).map((e) => (
              <tr key={`${e.period}-${e.entryType}-${e.number}`}>
                <Td className="font-mono text-xs">{e.entryType}</Td><Td className="font-mono text-xs">{e.number}</Td>
                <Td>{formatDate(e.date)}</Td><Td>{e.concept}</Td><Td className="text-right">{e.lines}</Td>
                <MoneyTd value={e.debit} /><Td>{e.draft ? 'Borrador' : 'Aplicada'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {entries.length > SHOWN && <p className="text-xs text-gray-500">Se muestran las primeras {SHOWN} partidas.</p>}
    </div>
  )
}
