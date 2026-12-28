import { addMoney, type Aging, type ApControl, type ApDocumentSummary, type ReportDoc, type ScheduleWeek, type SupplierStatement } from '@accounting/shared'
import { formatDate } from '@/lib/format'

const code = (label: string) => ({ label, kind: 'code' as const })
const money = (label: string, blankZero = false) => ({ label, kind: 'money' as const, blankZero })
const date = (label = 'Fecha') => ({ label, kind: 'date' as const })
const total = (cells: (string | null)[]) => ({ cells, style: 'total' as const })

export const documentsDoc = (rows: ApDocumentSummary[], subtitle: string): ReportDoc => ({
  title: 'Comprobantes de compra', subtitle, orientation: 'landscape',
  sections: [{
    columns: [date('Recibido'), code('Tipo'), code('Número'), { label: 'Proveedor' }, date('Vence'), money('Gravado', true), money('Exento', true), money('IVA', true), money('Total'), money('Abonos', true), money('Saldo', true)],
    rows: [
      ...rows.map((d) => ({
        cells: [d.receivedDate, d.typeCode, d.number, d.status === 'voided' ? `${d.partyName} (ANULADO)` : d.partyName, d.dueDate, d.taxable, d.exempt, d.vat, d.total, d.paid, d.balance],
        style: d.status === 'voided' ? ('muted' as const) : ('normal' as const),
      })),
      total(['Saldo por pagar', ...Array<null>(9).fill(null), addMoney(...rows.filter((d) => d.status === 'open').map((d) => d.balance))]),
    ],
  }],
})

export const agingDoc = (a: Aging, subtitle: string, detail: boolean): ReportDoc => ({
  title: 'Antigüedad de saldos de proveedores', subtitle, orientation: 'landscape',
  sections: [{
    columns: [code('Código'), { label: 'Proveedor' }, ...a.labels.map((l) => money(l, true)), money('Total')],
    rows: [
      ...a.rows.flatMap((r) => [
        { cells: [r.partyCode, r.partyName, ...r.buckets, r.total], style: detail ? ('bold' as const) : ('normal' as const) },
        ...(detail ? a.documents.filter((d) => d.partyId === r.partyId).map((d) => ({
          cells: [d.typeCode, `${d.number} · vence ${formatDate(d.dueDate)}`, ...a.labels.map((_, i) => (i === d.bucket ? d.balance : null)), d.balance],
        })) : []),
      ]),
      total(['Total', null, ...a.totals, a.total]),
    ],
  }],
})

export const statementDoc = (s: SupplierStatement, subtitle: string): ReportDoc => ({
  title: 'Estado de cuenta de proveedor', subtitle,
  sections: [{
    columns: [date(), code('Documento'), { label: 'Detalle' }, money('Compras', true), money('Abonos', true), money('Saldo')],
    rows: [
      { cells: ['Saldo anterior', null, null, null, null, s.opening], style: 'bold' },
      ...s.rows.map((r) => ({ cells: [r.date, r.reference, r.detail, r.charge, r.payment, r.balance] })),
      total(['Saldo final', null, null, s.totalCharges, s.totalPayments, s.closing]),
    ],
  }],
})

export const scheduleDoc = (weeks: ScheduleWeek[], subtitle: string): ReportDoc => ({
  title: 'Programación de pagos', subtitle,
  sections: weeks.map((w) => ({
    title: w.overdue ? 'Vencidos' : `Semana que termina el ${formatDate(w.weekEnding)}`,
    columns: [date('Vence'), { label: 'Proveedor' }, code('Tipo'), code('Número'), code('Quedan'), money('Saldo')],
    rows: [...w.documents.map((d) => ({ cells: [d.dueDate, d.partyName, d.typeCode, d.number, d.quedanNumber, d.balance] })), total(['Total', null, null, null, null, w.total])],
  })),
})

export const controlDoc = (c: ApControl, subtitle: string): ReportDoc => ({
  title: 'Cuentas por pagar contra contabilidad', subtitle,
  sections: [{
    columns: [code('Cuenta'), { label: 'Nombre' }, money('Según comprobantes'), money('Según contabilidad'), money('Diferencia')],
    rows: c.rows.map((r) => ({ cells: [r.accountCode, r.accountName, r.documents, r.ledger, r.difference] })),
  }],
  notes: [`Comprobantes sin provisionar: ${c.unposted}`],
})
