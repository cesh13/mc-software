'use client'

import { SettingsForm } from '@/components/ui/settings-form'

export function ReceivablesSettingsScreen() {
  return (
    <SettingsForm namespace="accounts-receivable" title="Configuración de cobros" intro="Cada cambio se graba al momento."
      sections={[
        { title: 'Contabilidad', fields: [
          { key: 'postToGl', label: 'Contabilizar los cobros', kind: 'check' }, { key: 'entryTypeId', label: 'Tipo de partida', kind: 'entryType' },
          { key: 'receivableAccountId', label: 'Cuenta de clientes', kind: 'account', hint: 'Para los clientes que no tienen una propia.' },
          { key: 'cashAccountId', label: 'Cuenta de caja', kind: 'account' },
          { key: 'checksAccountId', label: 'Cuenta de cheques postfechados', kind: 'account', hint: 'Necesaria para recibir cheques con fecha futura.' },
          { key: 'electronicAccountId', label: 'Cuenta de tarjetas y transferencias', kind: 'account', hint: 'Para las ventas de contado que no se pagan en efectivo.' },
        ] },
        { title: 'Crédito', fields: [
          {
            key: 'creditPolicy', label: 'Si el cliente pasa su límite o tiene saldo vencido', kind: 'select',
            options: [{ value: 'ninguna', label: 'Facturar sin avisar' }, { value: 'advertir', label: 'Avisar y dejar facturar' }, { value: 'bloquear', label: 'No dejar facturar al crédito' }],
          },
          { key: 'cashReportAmount', label: 'Efectivo del mes a vigilar por cliente', kind: 'money', hint: 'Los clientes que lleguen a este monto salen en Cobros en efectivo.' },
        ] },
      ]} />
  )
}
