// Catalogs of the VAT books: the codes Hacienda publishes for the F07 v14 annexes
// (docs/legacy/iva64/anexos-f07.md). Browser-safe.
import type { TaxBook } from './tax.js'

// ── Document types and classes ──────────────────────────────────────────
export type TaxDocumentType = { code: string; name: string; sign: 1 | -1; books: readonly TaxBook[] }

export const TAX_DOCUMENT_TYPES: readonly TaxDocumentType[] = [
  { code: '01', name: 'Factura de consumidor final', sign: 1, books: ['ventas_consumidor'] },
  { code: '02', name: 'Factura de venta simplificada', sign: 1, books: ['ventas_consumidor'] },
  { code: '03', name: 'Comprobante de crédito fiscal', sign: 1, books: ['compras', 'ventas_contribuyente', 'renta_retenida'] },
  { code: '05', name: 'Nota de crédito', sign: -1, books: ['compras', 'ventas_contribuyente', 'ventas_consumidor'] },
  { code: '06', name: 'Nota de débito', sign: 1, books: ['compras', 'ventas_contribuyente', 'ventas_consumidor'] },
  { code: '07', name: 'Comprobante de retención', sign: 1, books: ['renta_retenida'] },
  { code: '10', name: 'Tiquete de máquina registradora', sign: 1, books: ['ventas_consumidor'] },
  { code: '11', name: 'Factura de exportación', sign: 1, books: ['compras', 'ventas_consumidor'] },
  { code: '12', name: 'Declaración de mercancías', sign: 1, books: ['compras'] },
  { code: '13', name: 'Mandamiento de ingreso', sign: 1, books: ['compras'] },
  { code: '14', name: 'Factura de sujeto excluido', sign: 1, books: ['compras'] },
  { code: '99', name: 'Recibo u otro comprobante', sign: 1, books: ['renta_retenida'] },
]
export const taxDocumentType = (code: string) => TAX_DOCUMENT_TYPES.find((t) => t.code === code)
export const taxTypesOf = (book: TaxBook) => TAX_DOCUMENT_TYPES.filter((t) => t.books.includes(book))
export const EXCLUDED_SUBJECT = '14'

export const TAX_DOCUMENT_CLASSES = {
  '1': 'Impreso por imprenta o tiquete',
  '2': 'Formulario único',
  '3': 'Otros',
  '4': 'Documento tributario electrónico',
} as const
export type TaxDocumentClass = keyof typeof TAX_DOCUMENT_CLASSES
export const DTE_CLASS: TaxDocumentClass = '4'

// ── Income-tax classification asked by the annexes ──────────────────────
export const PURCHASE_OPERATION_TYPES: Record<string, string> = {
  '1': 'Gravada', '2': 'No gravada', '3': 'Excluido o no constituye renta', '4': 'Mixta',
  '8': 'Informada en más de un anexo', '9': 'Institución pública u operación no deducible',
}
export const COST_CLASSES: Record<string, string> = { '1': 'Costo', '2': 'Gasto', '8': 'Informada en más de un anexo', '9': 'No aplica' }
export const COST_SECTORS: Record<string, string> = {
  '1': 'Industria', '2': 'Comercio', '3': 'Agropecuaria', '4': 'Servicios, profesiones, artes y oficios',
  '8': 'Informada en más de un anexo', '9': 'No aplica',
}
export const COST_TYPES: Record<string, string> = {
  '1': 'Gastos de venta sin donación',
  '2': 'Gastos de administración sin donación',
  '3': 'Gastos financieros sin donación',
  '4': 'Costo de artículos importados o internados',
  '5': 'Costo de artículos producidos o comprados internamente',
  '6': 'Costos indirectos de fabricación',
  '7': 'Mano de obra',
  '8': 'Informada en más de un anexo',
  '9': 'No aplica',
}
export const SALE_OPERATION_TYPES: Record<string, string> = {
  '1': 'Gravada', '2': 'No gravada o exenta', '3': 'Excluida o no constituye renta', '4': 'Mixta',
  '12': 'Ya sujeta a retención (F14 y F910)', '13': 'Sujeto pasivo excluido (art. 6 LISR)',
}
export const INCOME_TYPES: Record<string, string> = {
  '1': 'Profesiones, artes y oficios', '2': 'Actividades de servicios', '3': 'Actividades comerciales',
  '4': 'Actividades industriales', '5': 'Actividades agropecuarias', '6': 'Utilidades y dividendos',
  '7': 'Exportaciones de bienes', '8': 'Servicios realizados en el exterior y utilizados en El Salvador',
  '9': 'Exportaciones de servicios', '10': 'Otras rentas gravables',
  '12': 'Ya sujeto a retención (F14 y F910)', '13': 'Sujeto pasivo excluido (art. 6 LISR)',
}
