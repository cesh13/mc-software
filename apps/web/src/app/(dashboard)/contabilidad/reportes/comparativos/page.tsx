'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { ComparativeScreen } from '@/components/contabilidad/reports/ComparativeScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ComparativeScreen />
    </Suspense>
  )
}
