import type { Account } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { ConfirmDialog } from '@/components/ui/feedback'

export function DeactivateDialog({ account, error, onConfirm, onClose }: {
  account: Account | null
  error: unknown
  onConfirm: (a: Account) => void
  onClose: () => void
}) {
  return (
    <ConfirmDialog
      open={account !== null}
      danger
      title="Eliminar cuenta"
      confirmLabel="Eliminar"
      message={
        <>
          ¿Desea eliminar la cuenta {account?.code} - {account?.name}? Quedará inactiva.
          {!!error && <span className="mt-2 block text-red-700">{errorMessage(error)}</span>}
        </>
      }
      onConfirm={() => account && onConfirm(account)}
      onClose={onClose}
    />
  )
}
