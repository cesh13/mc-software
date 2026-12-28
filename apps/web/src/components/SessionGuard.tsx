'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'
import { ChangePasswordForm } from './account/ChangePasswordForm'
import { Alert, PageHeader } from './ui/feedback'

type State = 'loading' | 'ready' | 'must-change'

// Sends visitors without a session to the login, and users with a temporary
// password to change it before anything else.
export default function SessionGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [state, setState] = useState<State>('loading')

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    authClient.getSession().then(({ data }: any) => {
      if (!data?.session) router.replace('/login')
      else setState(data.user?.mustChangePassword ? 'must-change' : 'ready')
    })
  }, [router])

  if (state === 'loading') return null
  if (state === 'must-change') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
          <PageHeader title="Cambie su contraseña" />
          <div className="mb-4"><Alert kind="info">Entró con una contraseña temporal. Elija una propia para continuar.</Alert></div>
          <ChangePasswordForm onDone={() => setState('ready')} onCancel={() => void authClient.signOut().then(() => router.replace('/login'))} />
        </div>
      </div>
    )
  }
  return <>{children}</>
}
