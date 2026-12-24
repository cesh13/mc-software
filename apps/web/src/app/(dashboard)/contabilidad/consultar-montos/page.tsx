'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { AmountSearchScreen } from '@/components/contabilidad/entries/AmountSearchScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AmountSearchScreen />
    </Suspense>
  )
}
