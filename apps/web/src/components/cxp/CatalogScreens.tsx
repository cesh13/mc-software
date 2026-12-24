'use client'

import { useState } from 'react'
import { AP_EFFECTS, AP_EFFECT_LABELS, type ApDocumentType, type Supplier } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { FormDialog } from '@/components/inventario/FormDialog'
import { useCatalog } from '@/components/inventario/use-inventory'
import { ModuleCatalog } from '@/components/modulo/ModuleCatalog'
import { MonthCloseScreen } from '@/components/modulo/MonthCloseScreen'
import { SettingsForm, type SettingField } from '@/components/modulo/SettingsForm'
import { AP_API, useModuleEnabled, useModuleMutation } from '@/components/modulo/use-module'
import { cx } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { MoneyTd, Table, Td, Th, rowClass } from '@/components/ui/table'
import { useSuppliers } from './use-ap'

export function DocumentTypesScreen() {
  return (
    <ModuleCatalog<ApDocumentType>
      url={`${AP_API}/document-types`} title="Tipos de comprobante" noun="tipo de comprobante" permission="ap.config.manage"
      blank={{ code: '', name: '', effect: 'increase', dteType: '', isNote: false }}
      fields={[
        { key: 'code', label: 'Código', kind: 'text', maxLength: 5, upper: true, required: true },
        { key: 'name', label: 'Nombre', kind: 'text', maxLength: 60, required: true },
        { key: 'effect', label: 'Efecto en la deuda', kind: 'select', options: AP_EFFECTS.map((e) => ({ value: e, label: AP_EFFECT_LABELS[e] })) },
        { key: 'dteType', label: 'Tipo de documento de Hacienda', kind: 'select', options: [
          { value: '', label: 'Ninguno: no va al libro de compras' }, { value: '03', label: '03 - Crédito fiscal' }, { value: '05', label: '05 - Nota de crédito' },
          { value: '06', label: '06 - Nota de débito' }, { value: '14', label: '14 - Sujeto excluido' },
        ] },
        { key: 'isNote', label: 'Es una nota: se aplica a otro comprobante', kind: 'check', span: 2 },
      ]}
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{!r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>}</> },
        { label: 'Efecto', className: 'w-44', render: (r) => AP_EFFECT_LABELS[r.effect] },
        { label: 'Nota', className: 'w-20', render: (r) => (r.isNote ? 'Sí' : '') },
        { label: 'Hacienda', className: 'w-24 font-mono text-xs', render: (r) => r.dteType ?? '' },
      ]}
    />
  )
}

// What Cuentas por pagar adds to a supplier: its account and its credit days.
export function SuppliersScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const list = useSuppliers()
  const [q, setQ] = useState('')
  const [withBalance, setWithBalance] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const save = useModuleMutation((v: { id: string; input: Record<string, unknown> }) => apiFetch(`${AP_API}/suppliers/${v.id}`, { method: 'PUT', json: v.input }))
  const text = q.trim().toLowerCase()
  const rows = (list.data ?? []).filter((s) =>
    (!text || `${s.code} ${s.name} ${s.nrc ?? ''} ${s.nit ?? ''}`.toLowerCase().includes(text)) && (!withBalance || s.balance !== '0.00'))
  const open = (s: Supplier) => { if (can('ap.supplier.manage')) { save.reset(); setEditing(s) } }
  return (
    <div>
      <PageHeader title="Condiciones de proveedores" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Buscar" className="w-72"><Input autoFocus value={q} maxLength={60} placeholder="Código, nombre, NRC o NIT" onChange={(e) => setQ(e.target.value)} /></Field>
        <Checkbox label="Solo con saldo" checked={withBalance} onChange={(e) => setWithBalance(e.target.checked)} />
      </div>
      {list.isLoading && <Loading />}
      {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && !rows.length && <p className="py-6 text-sm text-gray-500">No hay proveedores. Se agregan en Clientes y proveedores, marcando “Proveedor”.</p>}
      {rows.length > 0 && (
        <Table aria-label="Proveedores">
          <thead><tr><Th className="w-28">Código</Th><Th>Nombre</Th><Th className="w-28">NRC</Th><Th className="w-36">Cuenta contable</Th><Th className="w-28 text-right">Días de crédito</Th><Th className="w-32 text-right">Saldo</Th></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.partyId} tabIndex={0} className={cx(rowClass, 'cursor-pointer focus:bg-blue-50 focus:outline-none', !s.isActive && 'text-gray-400')} onClick={() => open(s)} onKeyDown={(e) => e.key === 'Enter' && open(s)}>
                <Td className="font-mono text-xs">{s.code}</Td><Td>{s.name}{s.isLargeTaxpayer && <span className="ml-2 text-xs text-gray-500">gran contribuyente</span>}</Td><Td>{s.nrc}</Td>
                <Td className="font-mono text-xs">{s.accountCode ?? (s.effectiveAccountId ? 'La general' : <span className="text-red-700">Falta</span>)}</Td>
                <Td className="text-right">{s.creditDays || ''}</Td><MoneyTd value={s.balance} />
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <FormDialog key={editing.partyId} title={editing.name} editing saving={save.isPending} error={save.error} onClose={() => setEditing(null)}
          initial={{ accountId: editing.accountId, expenseAccountId: editing.expenseAccountId, creditDays: String(editing.creditDays), bankAccount: editing.bankAccount ?? '' }}
          fields={[
            { key: 'accountId', label: 'Cuenta de proveedor', kind: 'account', hint: 'Vacía: se usa la cuenta general de la configuración.', span: 2 },
            { key: 'expenseAccountId', label: 'Cuenta de gasto o costo usual', kind: 'account', hint: 'Se propone en sus comprobantes.', span: 2 },
            { key: 'creditDays', label: 'Días de crédito', kind: 'text', maxLength: 3 },
            { key: 'bankAccount', label: 'Cuenta bancaria del proveedor', kind: 'text', maxLength: 60 },
          ]}
          onSave={async (v) => {
            await save.mutateAsync({ id: editing.partyId, input: { ...v, creditDays: Number(v.creditDays ?? 0) } })
            setEditing(null)
          }} />
      )}
    </div>
  )
}

export const ApPeriodsScreen = () => (
  <MonthCloseScreen title="Cierre de mes de cuentas por pagar" url={`${AP_API}/periods`} permission="ap.period" blocks="ingresar, modificar ni anular comprobantes, provisiones y abonos de ese mes" />
)

const field = (key: string, label: string, over: Record<string, unknown> = { kind: 'account' }) => ({ namespace: 'ap', key, label, ...over }) as SettingField
export function ApSettingsScreen() {
  const { can } = usePermissions()
  const inventory = useModuleEnabled('inventory')
  const movementTypes = useCatalog('movement-types')
  const options = (movementTypes.data ?? []).filter((t) => t.kind === 'compra').map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` }))
  return (
    <SettingsForm title="Configuración de cuentas por pagar" sections={[
      { title: 'Partida de provisión', fields: [
        field('entryTypeId', 'Tipo de partida', { kind: 'entryType' }),
        field('provisionMode', 'Al generar la provisión', { kind: 'select', options: [{ value: 'lote', label: 'Una partida para todos los comprobantes' }, { value: 'documento', label: 'Una partida por comprobante' }] }),
        field('payableAccountId', 'Cuenta general de proveedores'),
        field('vatAccountId', 'Cuenta de IVA crédito fiscal'),
        field('vatWithheldAccountId', 'Cuenta de IVA retenido a proveedores'),
        field('vatPerceivedAccountId', 'Cuenta de IVA percibido por proveedores'),
        field('incomeTaxAccountId', 'Cuenta de renta retenida'),
      ] },
      ...(inventory && can('inv.config.view') ? [{ title: 'Compras con mercadería', fields: [
        field('purchaseMovementTypeId', 'Tipo de movimiento de inventario', { kind: 'select', options, empty: '(sin elegir)', hint: 'Con este tipo entra la mercadería al grabar la compra.' }),
      ] }] : []),
      { title: 'Vencimientos', fields: [
        field('dueOnFriday', 'Pasar el vencimiento al viernes de esa semana', { kind: 'check' }),
        field('agingLimits', 'Rangos de la antigüedad de saldos (días)', {
          kind: 'text', hint: 'De menor a mayor, separados por coma.', show: (v: unknown) => (Array.isArray(v) ? v.join(', ') : ''),
          parse: (s: string) => s.split(/[,\s]+/).filter(Boolean).map(Number),
        }),
      ] },
    ]} />
  )
}
