import { INV_DIRECTION_LABELS, type ExpiryRow, type MovementSummary, type ReportDoc, type StockAlertRow } from '@accounting/shared'

// Exports of the period and warning reports: the same rows and totals their screens show.

const code = (label: string) => ({ label, kind: 'code' as const })
const qty = (label: string) => ({ label, kind: 'qty' as const })
const money = (label: string) => ({ label, kind: 'money' as const })
const date = (label: string) => ({ label, kind: 'date' as const })

export const movementSummaryDoc = (s: MovementSummary, title: string, subtitle: string, costs: boolean): ReportDoc => ({
  title, subtitle, orientation: 'landscape',
  sections: [
    {
      title: 'Por tipo de movimiento',
      columns: [{ label: 'Movimiento' }, code('Tipo'), { label: 'Nombre' }, { label: 'Documentos', kind: 'int' }, qty('Cantidad'), ...(costs ? [money('Valor')] : [])],
      rows: s.byType.map((t) => ({
        cells: [INV_DIRECTION_LABELS[t.direction], t.typeCode, t.typeName, String(t.documents), t.quantity, ...(costs ? [t.value] : [])],
      })),
    },
    {
      title: 'Por producto',
      columns: [
        code('Código'), { label: 'Descripción' }, { label: 'Unidad' }, qty('Inicial'), qty('Entradas'), qty('Salidas'), qty('Final'),
        ...(costs ? [money('Valor inicial'), money('Debe'), money('Haber'), money('Valor final')] : []),
      ],
      rows: [
        ...s.byItem.map((r) => ({
          cells: [
            r.itemCode, r.itemName, r.unit, r.openingQty, r.inQty, r.outQty, r.closingQty,
            ...(costs ? [r.openingValue, r.inValue, r.outValue, r.closingValue] : []),
          ],
        })),
        ...(costs ? [{
          cells: ['Total', null, null, null, null, null, null, s.totals.openingValue, s.totals.inValue, s.totals.outValue, s.totals.closingValue],
          style: 'total' as const,
        }] : []),
      ],
    },
  ],
})

export const stockAlertsDoc = (rows: StockAlertRow[], title: string, subtitle: string): ReportDoc => ({
  title, subtitle, orientation: 'landscape',
  sections: [{
    columns: [
      code('Código'), { label: 'Descripción' }, code('Grupo'), { label: 'Unidad' }, qty('Existencia'), qty('Mínimo'), qty('Máximo'),
      qty('Por reponer'), date('Última entrada'), date('Última salida'),
    ],
    rows: rows.map((r) => ({
      cells: [r.itemCode, r.itemName, r.groupCode, r.unit, r.quantity, r.minQty, r.maxQty, r.suggested, r.lastIn, r.lastOut],
    })),
  }],
})

const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
export const expiryStatus = (r: ExpiryRow) =>
  r.daysLeft === 0 ? 'Vence hoy' : r.daysLeft < 0 ? `Vencido hace ${days(-r.daysLeft)}` : `En ${days(r.daysLeft)}`

export const expiryDoc = (rows: ExpiryRow[], title: string, subtitle: string): ReportDoc => ({
  title, subtitle, orientation: 'landscape',
  sections: [{
    columns: [date('Vence'), { label: 'Estado' }, code('Lote'), code('Código'), { label: 'Descripción' }, code('Bodega'), { label: 'Unidad' }, qty('Existencia')],
    rows: rows.map((r) => ({ cells: [r.expiresOn, expiryStatus(r), r.lotNo, r.itemCode, r.itemName, r.warehouseCode, r.unit, r.quantity] })),
  }],
})
