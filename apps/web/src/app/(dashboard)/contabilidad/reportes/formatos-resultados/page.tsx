'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { StatementTemplatesScreen } from '@/components/contabilidad/statements/StatementTemplatesScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <StatementTemplatesScreen />
    </Suspense>
  )
}
