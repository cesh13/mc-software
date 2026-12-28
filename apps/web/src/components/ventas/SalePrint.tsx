'use client'

import { useMemo } from 'react'
import qrcode from 'qrcode-generator'
import { amountInWords, CREDIT_REASON_LABELS, DTE_TYPE_LABELS, SALE_TYPE_LABELS, type SaleDocument } from '@accounting/shared'
import { useEmpresa } from '@/lib/empresa'
import { formatDate, formatMoney } from '@/lib/format'
import { useEmpresaProfile } from '@/components/admin/use-empresa-profile'
import { formatCost, formatQty } from '@/components/inventario/format'
import { TotalsPanel } from './TotalsPanel'

// Printed copy ("representación gráfica"). Only an accepted production document
// goes out without the warning.
export function SalePrint({ doc: d }: { doc: SaleDocument }) {
  const { empresa } = useEmpresa()
  const p = useEmpresaProfile(empresa.id).data
  const { dte, customer: c } = d
  const mark = d.status === 'anulado' ? 'ANULADO' : dte && !dte.isDeliverable ? 'SIN VALIDEZ FISCAL' : null
  return (
    <article className="relative hidden text-[11px] leading-snug text-black print:block">
      {mark && <p className="mb-2 border-2 border-black py-1 text-center text-base font-bold tracking-widest">{mark}</p>}
      <header className="mb-3 flex justify-between gap-4 border-b border-black pb-2">
        <div>
          <h1 className="text-base font-bold">{p?.legalName || empresa.name}</h1>
          {p?.tradeName && <p>{p.tradeName}</p>}
          <p>{p?.giro}</p><p>{p?.address}</p><p>{[p?.phone && `Tel. ${p.phone}`, p?.email].filter(Boolean).join(' · ')}</p>
          <p>NIT {p?.nit} · NRC {p?.nrc}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold uppercase">{dte ? 'Documento tributario electrónico' : ''}</p>
          <p className="text-sm font-bold uppercase">{dte ? DTE_TYPE_LABELS[dte.type] : SALE_TYPE_LABELS[d.type]}</p>
          <p>No. interno {d.number}</p><p>Fecha {formatDate(d.date)} {d.time}</p>
        </div>
      </header>
      {dte && (
        <section className="mb-3 flex items-start justify-between gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            <dt className="font-semibold">Código de generación</dt><dd className="font-mono">{dte.generationCode}</dd>
            <dt className="font-semibold">Número de control</dt><dd className="font-mono">{dte.controlNo}</dd>
            <dt className="font-semibold">Sello de recepción</dt><dd className="break-all font-mono">{dte.seal ?? 'Pendiente'}</dd>
            <dt className="font-semibold">Transmisión</dt><dd>{dte.state === 'contingencia' ? 'Por contingencia' : 'Normal'}</dd>
          </dl>
          <Qr text={dte.qrUrl} />
        </section>
      )}
      <section className="mb-3 grid grid-cols-2 gap-x-6 border-y border-black py-1.5">
        <p><b>Cliente:</b> {c.name}</p><p><b>NRC:</b> {c.nrc ?? '-'} <b>NIT o DUI:</b> {c.nit ?? c.dui ?? c.otherDocument ?? '-'}</p>
        <p><b>Dirección:</b> {c.address ?? '-'}</p><p><b>Condición:</b> {d.condition === 'credito' ? `Crédito, vence ${formatDate(d.dueDate)}` : 'Contado'}</p>
        {d.purchaseOrder && <p><b>Orden de compra:</b> {d.purchaseOrder}</p>}
        {d.originalNumber && <p><b>Corrige:</b> crédito fiscal {d.originalNumber}{d.reason && ` · ${CREDIT_REASON_LABELS[d.reason]}`}</p>}
      </section>
      <table className="w-full border-collapse">
        <thead><tr className="border-b border-black text-left"><th className="w-16 text-right">Cantidad</th><th className="pl-3">Descripción</th><th className="w-20 text-right">Precio unit.</th><th className="w-20 text-right">Descuento</th><th className="w-20 text-right">No sujeto</th><th className="w-20 text-right">Exento</th><th className="w-24 text-right">Gravado</th></tr></thead>
        <tbody>
          {d.lines.map((l) => (
            <tr key={l.id} className="break-inside-avoid align-top">
              <td className="text-right tabular-nums">{formatQty(l.quantity)}</td><td className="pl-3">{l.code && `${l.code} `}{l.description}{l.lotNo && ` (lote ${l.lotNo})`}</td>
              <td className="text-right tabular-nums">{formatCost(l.unitPrice)}</td><td className="text-right tabular-nums">{formatMoney(l.discount, { blankZero: true })}</td>
              {(['no_sujeto', 'exento', 'gravado'] as const).map((t) => <td key={t} className="text-right tabular-nums">{l.tax === t ? formatMoney(l.amount) : ''}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="mt-3 flex break-inside-avoid items-start justify-between gap-6 border-t border-black pt-2">
        <div className="grow"><p><b>Son:</b> {amountInWords(d.total)}</p>{d.notes && <p className="mt-1"><b>Observaciones:</b> {d.notes}</p>}{d.voidReason && <p className="mt-1"><b>Anulado:</b> {d.voidReason}</p>}</div>
        <div className="w-56"><TotalsPanel type={d.type} totals={d} /></div>
      </footer>
    </article>
  )
}

function Qr({ text }: { text: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { d, n }
  }, [text])
  return <svg role="img" aria-label="Código QR de consulta en Hacienda" viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} className="h-28 w-28 shrink-0"><path d={path.d} fill="#000" shapeRendering="crispEdges" /></svg>
}
