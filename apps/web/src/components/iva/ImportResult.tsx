import { TAX_BOOK_LABELS, type TaxImportResult } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { cx } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'

const STATUS = { ok: 'Correcto', repetido: 'Ya estaba', error: 'Con error' } as const

export function ImportResult({ result: r, period }: { result: TaxImportResult; period: string }) {
  const rest = [r.skipped && `Ya estaban en los libros: ${r.skipped}`, r.failed && `Con error, no entran: ${r.failed}`].filter(Boolean).join('. ')
  return (
    <div className="flex flex-col gap-3">
      <Alert kind={r.failed ? 'warning' : r.dryRun ? 'info' : 'success'}>
        {r.dryRun ? `Documentos que se pueden grabar en ${period}: ${r.accepted}.` : `Documentos grabados: ${r.accepted}.`}{rest && ` ${rest}.`}
        {r.dryRun && r.accepted > 0 && ' Presione Grabar para guardarlos.'}
      </Alert>
      <Table aria-label="Resultado">
        <thead>
          <tr>
            <Th>Archivo o fila</Th><Th className="w-24">Resultado</Th><Th>Libro</Th><Th className="w-24">Fecha</Th><Th>Tercero</Th>
            <Th className="w-28 text-right">Total</Th><Th>Observaciones</Th>
          </tr>
        </thead>
        <tbody>
          {r.rows.map((x) => (
            <tr key={x.row}>
              <Td>{x.name}</Td>
              <Td className={cx('font-medium', x.status === 'error' ? 'text-red-700' : x.status === 'ok' ? 'text-green-700' : 'text-gray-500')}>{STATUS[x.status]}</Td>
              <Td>{x.book ? TAX_BOOK_LABELS[x.book] : ''}</Td><Td>{formatDate(x.date)}</Td><Td>{x.party}</Td><MoneyTd value={x.total} />
              <Td className="text-xs leading-5">{[x.message, ...x.warnings].filter(Boolean).join(' ')}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}
