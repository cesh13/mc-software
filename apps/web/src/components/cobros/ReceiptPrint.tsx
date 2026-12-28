'use client'

import { amountInWords, RECEIPT_FORM_LABELS, type Receipt } from '@accounting/shared'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { useEmpresaProfile } from '@/components/admin/use-empresa-profile'

// Receipt handed to the customer.
export function ReceiptPrint({ receipt: r }: { receipt: Receipt }) {
  const { empresa } = useEmpresa()
  const p = useEmpresaProfile(empresa.id).data
  const mark = r.checkStatus === 'rechazado' ? 'CHEQUE RECHAZADO' : r.status === 'anulado' ? 'ANULADO' : null
  return (
    <article className="hidden text-sm text-black print:block">
      {mark && <p className="mb-2 border-2 border-black py-1 text-center text-base font-bold tracking-widest">{mark}</p>}
      <header className="mb-4 flex justify-between border-b border-black pb-2">
        <div><h1 className="text-base font-bold">{p?.legalName || empresa.name}</h1><p>{p?.address}</p><p>{p?.phone && `Tel. ${p.phone}`}</p></div>
        <div className="text-right"><p className="text-base font-bold">RECIBO DE COBRO</p><p>No. {r.number}</p><p>Fecha {formatDate(r.date)}</p></div>
      </header>
      <p className="mb-2">Recibimos de <b>{r.partyName}</b></p>
      <p className="mb-2">la cantidad de <b>{formatMoney(r.amount)}</b> ({amountInWords(r.amount)})</p>
      <p className="mb-3">en {RECEIPT_FORM_LABELS[r.form].toLowerCase()}{r.form === 'CH' && ` No. ${r.checkNumber} del banco ${r.bank}`}{r.reference && `, referencia ${r.reference}`}.</p>
      {r.applications.length > 0 && (
        <table className="mb-3 w-80 border-collapse">
          <thead><tr className="border-b border-black text-left"><th>Documento</th><th className="text-right">Pagado</th></tr></thead>
          <tbody>{r.applications.map((a) => <tr key={a.documentId}><td>{a.number}</td><td className="text-right tabular-nums">{formatMoney(a.amount)}</td></tr>)}</tbody>
        </table>
      )}
      {r.unapplied !== '0.00' && <p className="mb-3">Queda a favor del cliente: {formatMoney(r.unapplied)}</p>}
      {r.form === 'CH' && <p className="mb-3 text-xs">Válido al hacerse efectivo el cheque.</p>}
      <p className="mt-12 w-64 border-t border-black pt-1 text-center">Recibido por</p>
    </article>
  )
}
