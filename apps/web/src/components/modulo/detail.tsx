import type { ReactNode } from 'react'
import type { Money } from '@accounting/shared'
import { addMoney } from '@accounting/shared'
import { MoneyTd, Table, Td, Th } from '@/components/ui/table'

// Pieces of the read-only view of a document.

export function Details({ children }: { children: ReactNode }) {
  return <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm lg:grid-cols-4">{children}</dl>
}
export function Detail({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === '') return null
  return <div><dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt><dd>{value}</dd></div>
}
export const SectionTitle = ({ children }: { children: ReactNode }) => <h2 className="mb-1 mt-4 text-sm font-semibold text-gray-800">{children}</h2>

export function EntryTable({ lines }: { lines: { accountCode: string; accountName: string; detail: string; debit: Money; credit: Money }[] }) {
  return (
    <Table aria-label="Partida">
      <thead><tr><Th className="w-32">Cuenta</Th><Th>Nombre</Th><Th>Detalle</Th><Th className="w-28 text-right">Cargo</Th><Th className="w-28 text-right">Abono</Th></tr></thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={i}>
            <Td className="font-mono text-xs">{l.accountCode}</Td><Td>{l.accountName}</Td><Td className="text-xs">{l.detail}</Td>
            <MoneyTd value={l.debit} /><MoneyTd value={l.credit} />
          </tr>
        ))}
        <tr>
          <Td colSpan={3} className="text-right font-semibold">Total</Td>
          <MoneyTd value={addMoney(...lines.map((l) => l.debit))} bold showZero /><MoneyTd value={addMoney(...lines.map((l) => l.credit))} bold showZero />
        </tr>
      </tbody>
    </Table>
  )
}
