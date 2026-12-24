'use client'

import { PeriodsScreen } from '@/components/inventario/PeriodsScreen'

export default function CobrosCierrePage() {
  return <PeriodsScreen api="/api/accounts-receivable" permission="ar.period" name="cuentas por cobrar" what="recibos ni cargos" />
}
