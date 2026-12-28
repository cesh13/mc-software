import type {
  AvailabilityRow, BankBalanceRow, BankBook, BankDocumentSummary, CashFlowRow, Reconciliation, ReportDoc,
} from '@accounting/shared'
import { addMoney } from '@accounting/shared'

// What each bank report exports: the same rows and totals its screen shows.
const code = (label: string) => ({ label, kind: 'code' as const })
const money = (label: string, blankZero = false) => ({ label, kind: 'money' as const, blankZero })
const date = (label = 'Fecha') => ({ label, kind: 'date' as const })
const total = (cells: (string | null)[]) => ({ cells, style: 'total' as const })

export const reconciliationDoc = (r: Reconciliation, subtitle: string): ReportDoc => {
  const pending = (direction: 'in' | 'out') => r.rows.filter((x) => !x.marked && x.direction === direction)
  const list = (title: string, rows: Reconciliation['rows'], sum: string) => ({
    title, columns: [date(), code('Tipo'), code('Número'), { label: 'Nombre o concepto' }, money('Monto')],
    rows: [...rows.map((x) => ({ cells: [x.date, x.typeCode, x.number, x.payeeName ?? x.concept, x.amount] })), total(['Total', null, null, null, sum])],
  })
  return {
    title: 'Conciliación bancaria', subtitle,
    sections: [
      {
        columns: [{ label: 'Concepto' }, money('Monto')],
        rows: [
          { cells: ['Saldo según el banco', r.statementBalance] },
          { cells: ['Más: remesas y abonos que el banco no muestra', r.outstandingIn] },
          { cells: ['Menos: cheques y cargos que el banco no muestra', r.outstandingOut] },
          { cells: ['Saldo según libros', r.bookBalance], style: 'bold' },
          total(['Diferencia', r.difference]),
        ],
      },
      list('Remesas y abonos pendientes', pending('in'), r.outstandingIn),
      list('Cheques y cargos pendientes', pending('out'), r.outstandingOut),
    ],
    signatures: [
      { name: r.preparedBy ?? '', role: 'Preparado por' }, { name: r.reviewedBy ?? '', role: 'Revisado por' }, { name: r.approvedBy ?? '', role: 'Autorizado por' },
    ],
  }
}

export const balancesDoc = (rows: BankBalanceRow[], subtitle: string): ReportDoc => ({
  title: 'Saldos en bancos', subtitle,
  sections: [{
    columns: [{ label: 'Banco' }, code('Cuenta'), { label: 'Descripción' }, money('Saldo'), code('Cuenta contable'), money('Saldo contable'), money('Diferencia', true)],
    rows: [
      ...rows.map((r) => ({ cells: [r.bankName, r.number, r.name, r.balance, r.glAccountCode, r.ledgerBalance, r.difference] })),
      total(['Total', null, null, addMoney(...rows.map((r) => r.balance)), null, null, null]),
    ],
  }],
})

export const bookDoc = (b: BankBook, subtitle: string): ReportDoc => ({
  title: 'Libro auxiliar de bancos', subtitle,
  sections: [{
    columns: [date(), code('Tipo'), code('Número'), { label: 'Nombre' }, { label: 'Concepto' }, money('Entradas', true), money('Salidas', true), money('Saldo')],
    rows: [
      { cells: ['Saldo anterior', null, null, null, null, null, null, b.opening], style: 'bold' },
      ...b.rows.map((r) => ({ cells: [r.date, r.typeCode, r.number, r.payeeName, r.reversal ? `Anulación: ${r.concept}` : r.concept, r.in, r.out, r.balance] })),
      total(['Saldo final', null, null, null, null, b.totalIn, b.totalOut, b.closing]),
    ],
  }],
})

export const availabilityDoc = (rows: AvailabilityRow[], subtitle: string): ReportDoc => {
  const sum = (k: 'previous' | 'in' | 'out' | 'balance' | 'postDated' | 'available') => addMoney(...rows.map((r) => r[k]))
  return {
    title: 'Disponibilidad bancaria', subtitle, orientation: 'landscape',
    sections: [{
      columns: [
        { label: 'Banco' }, code('Cuenta'), { label: 'Descripción' }, money('Saldo anterior'), money('Entradas', true), money('Salidas', true),
        money('Saldo'), money('Cheques posfechados', true), money('Disponible'),
      ],
      rows: [
        ...rows.map((r) => ({ cells: [r.bankName, r.number, r.name, r.previous, r.in, r.out, r.balance, r.postDated, r.available] })),
        total(['Total', null, null, sum('previous'), sum('in'), sum('out'), sum('balance'), sum('postDated'), sum('available')]),
      ],
    }],
  }
}

export const checksDoc = (rows: BankDocumentSummary[], subtitle: string, sum: string): ReportDoc => ({
  title: 'Cheques emitidos', subtitle,
  sections: [{
    columns: [date(), code('Cuenta'), code('Cheque'), { label: 'A nombre de' }, { label: 'Concepto' }, date('Se cobra desde'), money('Monto'), { label: 'Estado' }],
    rows: [
      ...rows.map((d) => ({
        cells: [d.date, d.accountNumber, d.number, d.payeeName, d.concept, d.postDatedFor, d.amount, d.status === 'voided' ? 'Anulado' : ''],
        style: d.status === 'voided' ? ('muted' as const) : ('normal' as const),
      })),
      total(['Total vigente', null, null, null, null, null, sum, null]),
    ],
  }],
})

export const cashFlowDoc = (rows: CashFlowRow[], subtitle: string): ReportDoc => ({
  title: 'Flujo de efectivo por cuenta', subtitle,
  sections: [{
    columns: [code('Cuenta'), { label: 'Nombre' }, money('Entró', true), money('Salió', true), money('Neto')],
    rows: [
      ...rows.map((r) => ({ cells: [r.accountCode, r.accountName, r.in, r.out, r.net] })),
      total(['Total', null, addMoney(...rows.map((r) => r.in)), addMoney(...rows.map((r) => r.out)), addMoney(...rows.map((r) => r.net))]),
    ],
  }],
})
