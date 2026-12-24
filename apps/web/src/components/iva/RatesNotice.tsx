'use client'

import Link from 'next/link'
import { Alert } from '@/components/ui/feedback'
import { useTaxSettings } from './use-tax'

// Until the accountant confirms the rates and formats, everything built on them says so.
export function RatesNotice() {
  const settings = useTaxSettings()
  if (!settings.data || settings.value('ratesConfirmed')) return null
  return (
    <div className="print:hidden">
      <Alert kind="warning">
        Las tasas y los formatos están pendientes de que el contador los confirme.{' '}
        <Link href="/iva/configuracion" className="font-medium underline">Revisarlos en Configuración</Link>.
      </Alert>
    </div>
  )
}
