'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { BudgetReportScreen } from '@/components/contabilidad/budget/BudgetReportScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <BudgetReportScreen />
    </Suspense>
  )
}
