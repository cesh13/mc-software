import type { Kardex, ReportDoc, StockRow, Valuation } from '@accounting/shared'

// What each inventory report exports: the same rows and totals its screen shows.

const code = (label: string) => ({ label, kind: 'code' as const })
const qty = (label: string, blankZero = false) => ({ label, kind: 'qty' as const, blankZero })
const money = (label: string, blankZero = false) => ({ label, kind: 'money' as const, blankZero })
const unitCost = (label: string) => ({ label, kind: 'cost' as const })

export const stockDoc = (rows: StockRow[], title: string, subtitle: string, lots: boolean): ReportDoc => ({
  title, subtitle,
  sections: [{
    columns: [
      code('Código'), { label: 'Descripción' }, code('Grupo'), code('Bodega'),
      ...(lots ? [code('Lote'), { label: 'Vence', kind: 'date' as const }] : []),
      { label: 'Unidad' }, qty('Existencia'), qty('Mínimo'),
    ],
    rows: rows.map((r) => ({
      cells: [r.itemCode, r.itemName, r.groupCode, r.warehouseCode, ...(lots ? [r.lotNo, r.expiresOn] : []), r.unit, r.quantity, r.minQty],
    })),
  }],
})

export function kardexDoc(k: Kardex, title: string, subtitle: string): ReportDoc {
  const costs = k.opening.value !== ''
  const balance = (label: string, b: { quantity: string; value: string }) => ({
    cells: [label, null, null, null, null, null, b.quantity, ...(costs ? [null, null, null, b.value] : [])], style: 'bold' as const,
  })
  return {
    title, subtitle,
    sections: [{
      columns: [
        { label: 'Fecha', kind: 'date' }, code('Documento'), code('Bodega'), { label: 'Referencia / lote' },
        qty('Entradas', true), qty('Salidas', true), qty('Saldo'),
        ...(costs ? [unitCost('Costo unit.'), money('Debe', true), money('Haber', true), money('Saldo valor')] : []),
      ],
      rows: [
        balance('Saldo inicial', k.opening),
        ...k.rows.map((r) => ({
          cells: [
            r.date, `${r.typeCode} ${r.number}`, r.warehouseCode,
            [r.isReversal ? 'Anulación' : r.reference, r.lotNo && `Lote ${r.lotNo}`].filter(Boolean).join(' · '),
            r.inQty, r.outQty, r.balanceQty, ...(costs ? [r.unitCost, r.inValue, r.outValue, r.balanceValue] : []),
          ],
          style: r.isReversal ? ('muted' as const) : ('normal' as const),
        })),
        balance('Saldo final', k.closing),
      ],
    }],
  }
}

export const valuationDoc = (v: Valuation, title: string, subtitle: string, compareLedger: boolean): ReportDoc => ({
  title, subtitle, orientation: 'landscape',
  sections: [
    {
      columns: [
        code('Código'), { label: 'Descripción' }, code('Grupo'), code('Cuenta'), qty('Existencia'), { label: 'Unidad' },
        unitCost('Costo promedio'), money('Valor'),
      ],
      rows: [
        ...v.rows.map((r) => ({
          cells: [r.itemCode, r.itemName, r.groupCode, r.inventoryAccountCode, r.quantity, r.unit, r.averageCost, r.value],
        })),
        { cells: ['Total', null, null, null, null, null, null, v.total], style: 'total' as const },
      ],
    },
    {
      title: 'Por cuenta de inventario',
      columns: [code('Cuenta'), { label: 'Nombre' }, money('Inventario'), ...(compareLedger ? [money('Saldo contable'), money('Diferencia')] : [])],
      rows: v.byAccount.map((a) => ({
        cells: [a.accountCode ?? '(sin cuenta)', a.accountName, a.value, ...(compareLedger ? [a.ledgerBalance, a.difference] : [])],
      })),
    },
  ],
})
