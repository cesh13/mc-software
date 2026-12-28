'use client'

import { useState } from 'react'
import { ACCOUNT_CODE_MAX, type Account } from '@accounting/shared'
import { Checkbox } from '@/components/ui/form'
import { ChangeCodeDialog } from '../ChangeCodeDialog'
import { useCoaMutations } from './use-coa'

// "Cambiar número a una cuenta" of the old system.
export function RecodeDialog({ account, onDone, onClose }: { account: Account; onDone: (a: Account) => void; onClose: () => void }) {
  const { recodeAccount } = useCoaMutations()
  const [includeChildren, setIncludeChildren] = useState(account.hasChildren)
  return (
    <ChangeCodeDialog
      title={`Cambiar código de ${account.code} - ${account.name}`}
      label="Código nuevo"
      current={account.code}
      maxLength={ACCOUNT_CODE_MAX}
      note="Los movimientos y presupuestos de la cuenta se conservan. El código nuevo se verá también en los reportes de meses anteriores."
      onClose={onClose}
      onSave={async (code, reason) => onDone(await recodeAccount.mutateAsync({ id: account.id, input: { code, reason, includeChildren } }))}
    >
      {account.hasChildren && (
        <Checkbox
          label={`Cambiar también las sub-cuentas que empiezan con ${account.code}`}
          checked={includeChildren}
          onChange={(e) => setIncludeChildren(e.target.checked)}
        />
      )}
    </ChangeCodeDialog>
  )
}
