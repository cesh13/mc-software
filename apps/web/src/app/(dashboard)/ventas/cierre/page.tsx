'use client'

import { PeriodsScreen } from '@/components/inventario/PeriodsScreen'

export default function VentasCierrePage() {
  return <PeriodsScreen api="/api/sales" permission="sal.period" name="facturación" what="ventas" />
}
