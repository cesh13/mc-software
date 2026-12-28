'use client'

import { CONCEPT_KIND_LABELS, type RunLine } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/feedback'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'
import { useSeesSalaries } from '../use-payroll'

// How the amount of one employee was reached, concept by concept.
export function LineDialog({ line: l, onClose }: { line: RunLine; onClose: () => void }) {
  const sees = useSeesSalaries()
  return (
    <Dialog open wide title={`${l.employeeCode} - ${l.employeeName}`} onClose={onClose} footer={<Button autoFocus onClick={onClose}>Cerrar (Esc)</Button>}>
      <Table aria-label="Detalle">
        <thead><tr><Th>Concepto</Th><Th className="w-32">Clase</Th><Th>Detalle</Th>{sees && <Th className="w-28 text-right">Monto</Th>}</tr></thead>
        <tbody>
          {l.items.map((i) => (
            <tr key={i.id}>
              <Td>{i.name}</Td><Td>{CONCEPT_KIND_LABELS[i.kind]}</Td><Td className="text-gray-600">{[i.quantity, i.note].filter(Boolean).join(' ')}</Td>
              {sees && <MoneyTd value={i.amount} />}
            </tr>
          ))}
          {sees && <tr className="bg-gray-50"><Td colSpan={3} className="font-semibold">Líquido a recibir</Td><MoneyTd value={l.net} bold showZero /></tr>}
        </tbody>
      </Table>
      {sees && (
        <p className="mt-3 text-sm text-gray-600">
          Base para ISSS {formatMoney(l.isssBase)} · Base para AFP {formatMoney(l.pensionBase)} · Base para renta {formatMoney(l.taxBase)}
        </p>
      )}
    </Dialog>
  )
}
