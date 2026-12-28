'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { BudgetScreen } from '@/components/contabilidad/budget/BudgetScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <BudgetScreen />
    </Suspense>
  )
}
