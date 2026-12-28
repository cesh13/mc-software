import { EXCLUDED_SUBJECT, type TaxAmountKey, type TaxBook } from '@accounting/shared'

// The five capture screens of the old system, each over one book.
export type Kind = 'compras' | 'excluidos' | 'contribuyentes' | 'consumidor' | 'renta'

export type AmountField = { key: TaxAmountKey; label: string }
export type AmountGroup = { title?: string; columns?: [string, string]; rows: (AmountField | [AmountField, AmountField])[] }

type KindInfo = {
  title: string
  book: TaxBook
  party: 'supplier' | 'customer' | null
  numberLabel: string
  // Column of the list.
  base: { label: string; keys: TaxAmountKey[] }
  tax: { label: string; keys: TaxAmountKey[] }
  groups: AmountGroup[]
  empty: string
}

const f = (key: TaxAmountKey, label: string): AmountField => ({ key, label })

// Fields in the order of the old screens (iva64/business-rules §6 to §10).
export const KINDS: Record<Kind, KindInfo> = {
  compras: {
    title: 'Registro de compras', book: 'compras', party: 'supplier', numberLabel: 'No. Comprobante',
    base: { label: 'Gravado', keys: ['internalTaxable', 'internmentTaxable', 'importTaxable', 'importServices'] },
    tax: { label: 'IVA', keys: ['internalVat', 'importVat'] },
    empty: 'No hay compras registradas en el mes.',
    groups: [
      {
        columns: ['Internas', 'Importaciones'],
        rows: [
          [f('internalExempt', 'Exentas'), f('importExempt', 'Exentas')],
          [f('internalTaxable', 'Gravadas'), f('importTaxable', 'Gravadas')],
          [f('internalVat', 'IVA'), f('importVat', 'IVA')],
        ],
      },
      {
        title: 'Internaciones y servicios',
        rows: [f('internmentExempt', 'Internaciones exentas'), f('internmentTaxable', 'Internaciones gravadas'), f('importServices', 'Importación de servicios')],
      },
      { title: 'Otros cargos', rows: [f('cotrans', 'Cotrans'), f('fovial', 'Fovial'), f('otherTaxes', 'Otros impuestos'), f('vatPerceived', 'IVA percibido')] },
      {
        title: 'No cambian el total',
        rows: [f('vatWithheld', 'IVA retenido'), f('vatWithheldFull', '13 % Retención'), f('vatAdvance', 'Anticipo a cuenta'), f('incomeTaxWithheld', 'Renta retenida')],
      },
    ],
  },
  excluidos: {
    title: 'Compras a excluidos', book: 'compras', party: 'supplier', numberLabel: 'No. Recibo',
    base: { label: 'Compra', keys: ['excludedAmount'] }, tax: { label: 'Renta', keys: ['incomeTaxWithheld'] },
    empty: 'No hay compras a sujetos excluidos en el mes.',
    groups: [{ rows: [f('excludedAmount', 'Compra excluida'), f('excludedVat', 'IVA retenido (13 %)'), f('incomeTaxWithheld', 'Renta')] }],
  },
  contribuyentes: {
    title: 'Ventas con crédito fiscal', book: 'ventas_contribuyente', party: 'customer', numberLabel: 'No. Comprobante',
    base: { label: 'Gravado', keys: ['taxable'] }, tax: { label: 'IVA', keys: ['vat'] },
    empty: 'No hay ventas con crédito fiscal en el mes.',
    groups: [
      { rows: [f('exempt', 'Venta exenta'), f('nonSubject', 'Venta no sujeta'), f('taxable', 'Venta gravada'), f('vat', 'IVA'), f('vatPerceived', 'IVA percibido')] },
      { title: 'Por cuenta de terceros', rows: [f('thirdParty', 'Venta de terceros'), f('thirdPartyVat', 'IVA de terceros')] },
      { title: 'No cambian el total', rows: [f('vatWithheld', 'IVA retenido'), f('vatAdvance', 'Anticipo a cuenta')] },
    ],
  },
  consumidor: {
    title: 'Ventas a consumidor final', book: 'ventas_consumidor', party: null, numberLabel: 'No. Comprobante',
    base: { label: 'Gravado con IVA', keys: ['taxableGross'] },
    tax: { label: 'Exportación', keys: ['exportsInside', 'exportsOutside', 'exportServices', 'freeZone'] },
    empty: 'No hay ventas a consumidor final en el mes.',
    groups: [
      {
        title: 'Detalle de la venta',
        rows: [
          f('exempt', 'Exentas'), f('exemptNonProportional', 'Internas exentas no sujetas a proporcionalidad'), f('nonSubject', 'No sujeta'),
          f('taxableGross', 'Brutas gravadas'), f('exportsOutside', 'Exportaciones fuera del área'), f('exportsInside', 'Exportaciones dentro del área'),
          f('exportServices', 'Exportaciones de servicio'), f('freeZone', 'Zona franca'), f('thirdParty', 'Terceros'),
        ],
      },
      { title: 'No cambia el total', rows: [f('vatWithheld', 'IVA retenido')] },
    ],
  },
  renta: {
    title: 'Registro de retenciones de renta', book: 'renta_retenida', party: 'supplier', numberLabel: 'No. Comprobante',
    base: { label: 'Gravadas', keys: ['incomeBase'] }, tax: { label: 'Renta', keys: ['incomeTaxWithheld'] },
    empty: 'No hay retenciones de renta en el mes.',
    groups: [{ rows: [f('incomeBase', 'Gravadas'), f('incomeTaxWithheld', 'Renta')] }],
  },
}

// Excluidos and compras share a book, told apart by the document type.
export const belongsTo = (kind: Kind, typeCode: string) =>
  kind === 'excluidos' ? typeCode === EXCLUDED_SUBJECT : kind !== 'compras' || typeCode !== EXCLUDED_SUBJECT
