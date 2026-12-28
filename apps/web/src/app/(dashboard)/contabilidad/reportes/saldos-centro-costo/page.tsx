'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { CostCenterBalancesScreen } from '@/components/contabilidad/reports/CostCenterBalancesScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CostCenterBalancesScreen />
    </Suspense>
  )
}
