'use client'

import {
  COST_CLASSES, COST_SECTORS, COST_TYPES, DTE_CLASS, INCOME_TYPES, PURCHASE_OPERATION_TYPES, SALE_OPERATION_TYPES, TAX_DOCUMENT_CLASSES,
  type IncomeCode,
} from '@accounting/shared'
import { DateInput } from '@/components/ui/date-input'
import { Field, Input, Select } from '@/components/ui/form'
import { SupplierPicker } from '@/components/terceros/SupplierPicker'
import { typesOf, withParty, type Draft, type TextKey } from './draft'
import { KINDS, type Kind } from './kinds'
import { useTaxQuery } from './use-tax'

type Props = { kind: Kind; d: Draft; set: (d: Draft) => void; readOnly: boolean }

// Where the cursor goes to write the next document.
export const NUMBER_FIELD = 'iva-numero'

const grid = 'grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'

// Left side of the capture screens: who, which document, and its classification.
export function EntryFields({ kind, d, set, readOnly }: Props) {
  const info = KINDS[kind]
  const isDte = d.documentClass === DTE_CLASS
  const income = useTaxQuery<IncomeCode[]>('/income/codes', {}, kind === 'renta' || kind === 'excluidos')
  const text = (key: TextKey, label: string, max = 100) => (
    <Field label={label}>
      <Input id={key === 'number' || key === 'controlNo' ? NUMBER_FIELD : undefined} value={d[key]} maxLength={max} readOnly={readOnly} onChange={(e) => set({ ...d, [key]: e.target.value })} />
    </Field>
  )
  const list = (key: TextKey, label: string, options: Record<string, string>, none = '(sin clasificar)') => (
    <Field label={label}>
      <Select value={d[key]} disabled={readOnly} onChange={(e) => set({ ...d, [key]: e.target.value })}>
        <option value="">{none}</option>
        {Object.entries(options).map(([code, name]) => <option key={code} value={code}>{code} - {name}</option>)}
      </Select>
    </Field>
  )
  return (
    <div className="flex flex-col gap-4">
      <div className={grid}>
        <Field label="Tipo de documento">
          <Select value={d.typeCode} disabled={readOnly} onChange={(e) => set({ ...d, typeCode: e.target.value })}>
            {typesOf(kind).map((t) => <option key={t.code} value={t.code}>{t.code} - {t.name}</option>)}
          </Select>
        </Field>
        <Field label="Clase de documento">
          <Select value={d.documentClass} disabled={readOnly} onChange={(e) => set({ ...d, documentClass: e.target.value })}>
            {Object.entries(TAX_DOCUMENT_CLASSES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </Select>
        </Field>
        <Field label="Fecha del comprobante">
          <DateInput value={d.documentDate} readOnly={readOnly} onChange={(v) => set({ ...d, documentDate: v })} />
        </Field>
        {!isDte && text('number', info.numberLabel)}
        {isDte && text('controlNo', kind === 'consumidor' ? 'Número de control (del)' : 'Número de control')}
        {isDte && text('generationCode', kind === 'consumidor' ? 'Código de generación (del)' : 'Código de generación')}
        {isDte && kind === 'consumidor' && text('controlNoTo', 'Número de control (al)')}
        {isDte && kind === 'consumidor' && text('generationCodeTo', 'Código de generación (al)')}
        {isDte && text('seal', 'Sello de recepción')}
        {!isDte && kind === 'consumidor' && text('numberTo', 'Al')}
        {!isDte && text('resolution', 'No. de resolución')}
        {!isDte && text('series', 'No. de serie')}
      </div>
      {info.party && (
        <div className="rounded-md border border-gray-200 p-3">
          {!readOnly && (
            <Field label={info.party === 'supplier' ? 'Buscar proveedor' : 'Buscar cliente'}>
              <SupplierPicker role={info.party} value={d.party} onChange={(v) => set(withParty(d, v))} />
            </Field>
          )}
          <div className={grid}>
            {text('name', 'Nombre', 200)}
            {kind !== 'excluidos' && kind !== 'renta' && text('nrc', 'No. de registro (NRC)', 25)}
            {text('nit', 'NIT', 25)}
            {text('dui', 'DUI', 25)}
          </div>
        </div>
      )}
      <div className={grid}>
        {(kind === 'compras' || kind === 'excluidos') && list('operationType', 'Tipo de operación', PURCHASE_OPERATION_TYPES, '(automático)')}
        {(kind === 'compras' || kind === 'excluidos') && list('costClass', 'Clasificación', COST_CLASSES)}
        {(kind === 'compras' || kind === 'excluidos') && list('sector', 'Sector', COST_SECTORS)}
        {(kind === 'compras' || kind === 'excluidos') && list('costType', 'Tipo de costo/gasto', COST_TYPES)}
        {(kind === 'contribuyentes' || kind === 'consumidor') && list('operationType', 'Tipo de operación', SALE_OPERATION_TYPES, '(automático)')}
        {(kind === 'contribuyentes' || kind === 'consumidor') && list('incomeType', 'Tipo de ingreso', INCOME_TYPES, '(el habitual)')}
        {(kind === 'renta' || kind === 'excluidos') && list(
          'incomeCode', 'Código de ingreso', Object.fromEntries((income.data ?? []).filter((c) => c.isActive || c.code === d.incomeCode).map((c) => [c.code, c.name])), '(sin elegir)')}
        {(kind === 'compras' || kind === 'contribuyentes') && text('withholdingNumber', 'No. comprobante de retención')}
        {(kind === 'compras' || kind === 'contribuyentes') && !!d.withholdingNumber && (
          <>
            {text('withholdingSeries', 'Serie de la retención')}
            {text('withholdingResolution', 'Resolución de la retención')}
            <Field label="Fecha de la retención">
              <DateInput value={d.withholdingDate} readOnly={readOnly} onChange={(v) => set({ ...d, withholdingDate: v })} />
            </Field>
          </>
        )}
        {text('concept', 'Concepto', 250)}
      </div>
    </div>
  )
}
