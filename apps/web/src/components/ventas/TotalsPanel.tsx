import { addMoney, isZeroMoney, type SaleTotals, type SaleType } from '@accounting/shared'
import { formatMoney } from '@/lib/format'
import { cx } from '@/components/ui/button'

// The column at the right of the old screen. A factura carries its VAT inside "Gravado".
export function TotalsPanel({ type, totals: t, className }: { type: SaleType; totals: SaleTotals | null; className?: string }) {
  const rows: [string, string | undefined, boolean?][] = type === 'F'
    ? [['Gravado (con IVA)', t && addMoney(t.taxable, t.vat)], ['Exento', t?.exempt], ['No sujeto', t?.nonSubject, true], ['Retención 1 %', t?.vatWithheld]].map((x) => x as [string, string, boolean?])
    : [['Exento', t?.exempt], ['No sujeto', t?.nonSubject, true], [type === 'E' ? 'Exportación' : 'Gravado', t?.taxable], ['IVA', t?.vat, type === 'E'], ['Percepción 1 %', t?.vatPerceived, true],
      ['Retención 1 %', t?.vatWithheld, type === 'E'], ['Flete', t?.freight, true], ['Seguro', t?.insurance, true]]
  return (
    <dl className={cx('self-start rounded-md border border-gray-200 bg-gray-50 p-3 text-sm', className)} aria-live="polite">
      {rows.filter(([, v, hide]) => !hide || (v && !isZeroMoney(v))).map(([label, v]) => (
        <div key={label} className="flex justify-between py-0.5"><dt className="text-gray-600">{label}</dt><dd className="tabular-nums">{formatMoney(v ?? '0.00')}</dd></div>
      ))}
      <div className="mt-1 flex justify-between border-t border-gray-300 pt-1 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(t?.total ?? '0.00')}</dd></div>
    </dl>
  )
}
