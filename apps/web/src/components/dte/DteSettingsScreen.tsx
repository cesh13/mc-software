'use client'

import { DTE_ENVIRONMENTS, DTE_NUMBERING_LABELS } from '@accounting/shared'
import { usePermissions } from '@/lib/permissions'
import { useApi } from '@/lib/use-api'
import { SettingsForm } from '@/components/ui/settings-form'
import { CredentialsForm } from './CredentialsForm'
import { ResponsibleForm } from './ResponsibleForm'
import { SetupNotice } from './SetupNotice'
import { DTE, ENVIRONMENT_LABELS, type DteSetup } from './use-dte'

export function DteSettingsScreen() {
  const { can } = usePermissions()
  const setup = useApi<DteSetup>(`${DTE}/status`)
  return (
    <SettingsForm namespace="dte" title="Configuración de factura electrónica" intro="Cada cambio se graba al momento."
      sections={[
        { title: 'Hacienda', fields: [
          { key: 'environment', label: 'Ambiente', kind: 'select', options: DTE_ENVIRONMENTS.map((value) => ({ value, label: ENVIRONMENT_LABELS[value] })), hint: 'Pase a producción solo con la autorización de Hacienda.', confirm: { value: 'produccion', message: 'Desde ahora cada documento se envía a Hacienda y tiene validez fiscal. ¿Ya tiene la autorización de Hacienda como emisor?' } },
          { key: 'numberingScope', label: 'Correlativo del número de control', kind: 'select', options: Object.entries(DTE_NUMBERING_LABELS).map(([value, label]) => ({ value, label })) },
          { key: 'waitSeconds', label: 'Segundos de espera al facturar', kind: 'number', min: 1, max: 60 },
        ] },
        { title: 'Plazos para invalidar', fields: [
          { key: 'invalidationMonths', label: 'Meses para facturas y exportaciones', kind: 'number', min: 1, max: 24 },
          { key: 'invalidationBusinessDays', label: 'Días hábiles del mes siguiente para créditos fiscales y notas', kind: 'number', min: 1, max: 20 },
        ] },
      ]}>
      <SetupNotice setup={setup.data} />
      <ResponsibleForm />
      {can('dte.settings.manage') && setup.data && <CredentialsForm setup={setup.data} />}
    </SettingsForm>
  )
}
