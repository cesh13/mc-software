'use client'

import type { ConceptKind, RunDetail, RunLine } from '@accounting/shared'
import { formatDate, formatMoney } from '@/lib/format'

// "Recibo de pago": print only, two per letter page.
export function Payslips({ run, empresaName }: { run: RunDetail; empresaName: string }) {
  return (
    <>
      {run.lines.map((l) => (
        <section key={l.id} className="mb-8 break-inside-avoid border border-gray-800 p-4 text-xs">
          <header className="mb-3 flex justify-between border-b border-gray-400 pb-2">
            <div><p className="text-sm font-semibold">{empresaName}</p><p>Recibo de pago{run.status !== 'cerrada' && ' (BORRADOR)'}</p></div>
            <div className="text-right"><p>{run.type === 'liquidacion' ? 'Liquidación' : run.label}</p><p>Fecha de pago {formatDate(run.payDate)}</p></div>
          </header>
          <p className="mb-3">
            <strong>{l.employeeCode} {l.employeeName}</strong>
            {[l.positionName, l.departmentName].filter(Boolean).map((x) => ` · ${x}`)}
          </p>
          <div className="grid grid-cols-2 gap-6">
            <Side line={l} kind="ingreso" title="Ingresos" total={l.gross} />
            <Side line={l} kind="descuento" title="Descuentos" total={l.deductions} />
          </div>
          <p className="mt-3 border-t border-gray-400 pt-2 text-right text-sm font-semibold">Líquido a recibir: ${formatMoney(l.net)}</p>
          <div className="mt-10 flex justify-between gap-10">
            <p className="grow border-t border-gray-800 pt-1">RECIBÍ CONFORME</p>
            <p className="grow border-t border-gray-800 pt-1">Fecha</p>
          </div>
        </section>
      ))}
    </>
  )
}

function Side({ line, kind, title, total }: { line: RunLine; kind: ConceptKind; title: string; total: string | null }) {
  return (
    <table className="w-full self-start">
      <thead><tr><th colSpan={2} className="pb-1 text-left font-semibold">{title}</th></tr></thead>
      <tbody>
        {line.items.filter((i) => i.kind === kind).map((i) => (
          <tr key={i.id}>
            <td>{i.name}{i.quantity && <span> ({i.quantity}{i.note ? ` ${i.note}` : ''})</span>}</td>
            <td className="text-right tabular-nums">{formatMoney(i.amount)}</td>
          </tr>
        ))}
        <tr className="border-t border-gray-400 font-semibold"><td>Total</td><td className="text-right tabular-nums">{formatMoney(total)}</td></tr>
      </tbody>
    </table>
  )
}
