import type { AnnexResult } from '@accounting/shared'
import { Alert } from '@/components/ui/feedback'
import { Table, Td, Th } from '@/components/ui/table'

const SHOWN = 200

export function AnnexPreview({ annex }: { annex: AnnexResult }) {
  const errors = annex.issues.filter((i) => i.blocking)
  const warnings = annex.issues.filter((i) => !i.blocking)
  const list = (items: AnnexResult['issues']) => (
    <ul className="mt-1 max-h-48 list-disc overflow-auto pl-5">
      {items.slice(0, SHOWN).map((i, n) => <li key={n}>{i.document}: {i.message}</li>)}
    </ul>
  )
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-gray-700">{annex.detail}</p>
      {errors.length > 0 && <Alert><b>{errors.length} {errors.length === 1 ? 'error' : 'errores'} por corregir</b>{list(errors)}</Alert>}
      {warnings.length > 0 && <Alert kind="warning"><b>{warnings.length} {warnings.length === 1 ? 'aviso' : 'avisos'} para revisar</b>{list(warnings)}</Alert>}
      {annex.rows.length === 0 ? <p className="py-6 text-sm text-gray-500">No hay datos para este archivo en el mes.</p> : (
        <>
          {annex.issues.length === 0 && <Alert kind="success">Listo para generar: no se encontraron errores.</Alert>}
          <Table aria-label={annex.label} className="text-xs">
            <thead><tr>{annex.columns.map((c, n) => <Th key={n} className="whitespace-nowrap">{c}</Th>)}</tr></thead>
            <tbody>
              {annex.rows.slice(0, SHOWN).map((r, n) => (
                <tr key={n}>{r.map((v, k) => <Td key={k} className="max-w-48 truncate whitespace-nowrap font-mono" title={v}>{v}</Td>)}</tr>
              ))}
            </tbody>
          </Table>
          <p className="text-xs text-gray-500">
            {annex.rows.length > SHOWN ? `Se muestran ${SHOWN} de ${annex.rows.length} filas; el archivo las lleva todas.` : `${annex.rows.length} filas.`} El archivo no lleva encabezados.
          </p>
        </>
      )}
    </div>
  )
}
