'use client'

import { Suspense } from 'react'
import { Loading } from '@/components/ui/feedback'
import { GlImportScreen } from '@/components/contabilidad/import/GlImportScreen'

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <GlImportScreen />
    </Suspense>
  )
}
