'use client'

import { INCOME_TYPES } from '@accounting/shared'
import { useCatalog } from '@/components/inventario/use-inventory'
import { SettingsForm, type SettingField } from '@/components/ui/settings-form'

const account = (key: string, label: string, hint?: string): SettingField => ({ key, label, kind: 'account', hint })

export function SalesSettingsScreen() {
  const types = useCatalog('movement-types')
  const warehouses = useCatalog('warehouses')
  const movement = (direction: string) => (types.data ?? []).filter((t) => t.direction === direction).map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` }))
  return (
    <SettingsForm namespace="sales" title="Configuración de facturación" intro="Cada venta genera una sola partida, con el ingreso, el IVA y el costo. Cada cambio se graba al momento."
      sections={[
        { title: 'Contabilidad', fields: [
          { key: 'postToGl', label: 'Contabilizar las ventas', kind: 'check' }, { key: 'entryTypeId', label: 'Tipo de partida', kind: 'entryType' },
          account('cashAccountId', 'Cuenta de caja', 'Ventas de contado sin cliente registrado.'),
        ] },
        { title: 'Cuentas de ingreso', fields: [
          account('salesAccountC', 'Ventas con crédito fiscal'), account('salesAccountF', 'Ventas con factura'), account('salesAccountE', 'Exportaciones'),
          account('returnsAccountId', 'Devoluciones y rebajas'), account('debitNoteAccountId', 'Notas de débito', 'Vacía: la de crédito fiscal.'), account('freightAccountId', 'Fletes y seguros cobrados'),
        ] },
        { title: 'IVA', fields: [
          account('vatAccountId', 'IVA débito fiscal'), account('vatWithheldAccountId', 'IVA retenido por clientes'), account('vatPerceivedAccountId', 'IVA percibido por pagar'),
          { key: 'vatRounding', label: 'Redondeo del IVA', kind: 'select', options: [{ value: 'total', label: 'Sobre el total del documento' }, { value: 'linea', label: 'En cada línea' }] },
          { key: 'identifyBuyerFrom', label: 'Identificar al cliente desde', kind: 'money' },
          { key: 'incomeType', label: 'Tipo de ingreso para renta', kind: 'select', options: Object.entries(INCOME_TYPES).map(([value, label]) => ({ value, label })) },
        ] },
        { title: 'Inventario', fields: [
          { key: 'saleMovementTypeId', label: 'Movimiento de venta', kind: 'select', none: '(sin elegir)', options: movement('out') },
          { key: 'returnMovementTypeId', label: 'Movimiento de devolución', kind: 'select', none: '(sin elegir)', options: movement('in') },
          { key: 'damagedWarehouseId', label: 'Bodega de vencidos y averías', kind: 'select', none: '(la de la venta)', options: (warehouses.data ?? []).map((w) => ({ value: w.id, label: `${w.code} - ${w.name}` })) },
        ] },
      ]} />
  )
}
