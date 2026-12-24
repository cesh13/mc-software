'use client'

import {
  BNK_ACCOUNT_KINDS, BNK_ACCOUNT_KIND_LABELS, BNK_DIRECTIONS, BNK_DIRECTION_LABELS, BNK_TYPE_KINDS, BNK_TYPE_KIND_LABELS,
  type Bank, type BankAccount, type TransactionType,
} from '@accounting/shared'
import { ModuleCatalog } from '@/components/modulo/ModuleCatalog'
import { BANK_API, useModuleQuery } from '@/components/modulo/use-module'
import { MonthCloseScreen } from '@/components/modulo/MonthCloseScreen'
import { SettingsForm } from '@/components/modulo/SettingsForm'
import { useEntryTypes } from '@/components/contabilidad/entries/use-gl-setup'
import { formatDate } from '@/lib/format'

const URLS = { banks: `${BANK_API}/banks`, accounts: `${BANK_API}/accounts`, types: `${BANK_API}/transaction-types` }
export const useBankAccounts = (inactive = false) => useModuleQuery<BankAccount[]>(URLS.accounts, { inactive })
export const useTransactionTypes = (inactive = false) => useModuleQuery<TransactionType[]>(URLS.types, { inactive })

const inactiveMark = (r: { isActive: boolean }) => !r.isActive && <span className="ml-2 text-xs italic">(inactivo)</span>

export function BanksScreen() {
  return (
    <ModuleCatalog<Bank>
      url={URLS.banks} title="Bancos" noun="banco" permission="bnk.config.manage" blank={{ code: '', name: '' }}
      fields={[
        { key: 'code', label: 'Código', kind: 'text', maxLength: 5, upper: true, required: true },
        { key: 'name', label: 'Nombre', kind: 'text', maxLength: 60, required: true },
      ]}
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{inactiveMark(r)}</> },
      ]}
    />
  )
}

export function BankAccountsScreen() {
  const banks = useModuleQuery<Bank[]>(URLS.banks)
  return (
    <ModuleCatalog<BankAccount>
      url={URLS.accounts} title="Cuentas bancarias" noun="cuenta bancaria" permission="bnk.config.manage"
      blank={{
        bankId: '', number: '', name: '', kind: 'corriente', glAccountId: null, openingBalance: '0.00', openingDate: '', nextCheckNumber: '',
        openedOn: '', maturityDate: '', interestRate: '', liofExempt: false, affectsAvailability: true, notes: '',
      }}
      fields={[
        { key: 'bankId', label: 'Banco', kind: 'select', options: [{ value: '', label: 'Elija…' }, ...(banks.data ?? []).map((b) => ({ value: b.id, label: `${b.code} - ${b.name}` }))] },
        { key: 'number', label: 'Número de cuenta', kind: 'text', maxLength: 30, required: true, mono: true },
        { key: 'name', label: 'Descripción', kind: 'text', maxLength: 60, required: true },
        { key: 'kind', label: 'Clase', kind: 'select', options: BNK_ACCOUNT_KINDS.map((k) => ({ value: k, label: BNK_ACCOUNT_KIND_LABELS[k] })) },
        { key: 'glAccountId', label: 'Cuenta contable', kind: 'account', hint: 'De activo y de detalle.', span: 2 },
        { key: 'openingBalance', label: 'Saldo inicial', kind: 'money' },
        { key: 'openingDate', label: 'Fecha del saldo inicial', kind: 'date' },
        { key: 'nextCheckNumber', label: 'Próximo cheque', kind: 'text', maxLength: 10, mono: true },
        { key: 'interestRate', label: 'Tasa de interés (%)', kind: 'text', maxLength: 8 },
        { key: 'openedOn', label: 'Fecha de apertura', kind: 'date' },
        { key: 'maturityDate', label: 'Fecha de vencimiento', kind: 'date' },
        { key: 'liofExempt', label: 'Exenta del impuesto a operaciones financieras', kind: 'check' },
        { key: 'affectsAvailability', label: 'Incluir en la disponibilidad', kind: 'check' },
        { key: 'notes', label: 'Observaciones', kind: 'text', maxLength: 250, span: 2 },
      ]}
      columns={[
        { label: 'Número', className: 'w-40 font-mono text-xs', render: (r) => r.number },
        { label: 'Descripción', render: (r) => <>{r.name}{inactiveMark(r)}</> },
        { label: 'Banco', render: (r) => r.bankName },
        { label: 'Clase', className: 'w-24', render: (r) => BNK_ACCOUNT_KIND_LABELS[r.kind] },
        { label: 'Cuenta contable', className: 'w-36 font-mono text-xs', render: (r) => r.glAccountCode },
        { label: 'Saldo inicial al', className: 'w-28', render: (r) => formatDate(r.openingDate) },
        { label: 'Próximo cheque', className: 'w-28 font-mono text-xs', render: (r) => r.nextCheckNumber ?? '' },
      ]}
      // The form sends empty fields as null; these accept only text.
      prepare={(v) => ({ ...v, bankId: v.bankId ?? '', openingDate: v.openingDate ?? '' })}
    />
  )
}

export function TransactionTypesScreen() {
  const entryTypes = useEntryTypes()
  return (
    <ModuleCatalog<TransactionType>
      url={URLS.types} title="Tipos de movimiento bancario" noun="tipo de movimiento" permission="bnk.config.manage"
      blank={{ code: '', name: '', kind: 'check', direction: 'out', entryTypeId: '' }}
      fields={[
        { key: 'code', label: 'Código', kind: 'text', maxLength: 7, upper: true, required: true },
        { key: 'name', label: 'Nombre', kind: 'text', maxLength: 40, required: true },
        { key: 'kind', label: 'Clase', kind: 'select', options: BNK_TYPE_KINDS.map((k) => ({ value: k, label: BNK_TYPE_KIND_LABELS[k] })) },
        { key: 'direction', label: 'Efecto en la cuenta', kind: 'select', options: BNK_DIRECTIONS.map((d) => ({ value: d, label: BNK_DIRECTION_LABELS[d] })) },
        { key: 'entryTypeId', label: 'Tipo de partida', kind: 'select', span: 2, options: [{ value: '', label: 'Elija…' }, ...(entryTypes.data ?? []).map((t) => ({ value: t.id, label: `${t.code} - ${t.name}` }))] },
      ]}
      columns={[
        { label: 'Código', className: 'w-24 font-mono text-xs', render: (r) => r.code },
        { label: 'Nombre', render: (r) => <>{r.name}{inactiveMark(r)}</> },
        { label: 'Clase', className: 'w-36', render: (r) => BNK_TYPE_KIND_LABELS[r.kind] },
        { label: 'Efecto', className: 'w-32', render: (r) => BNK_DIRECTION_LABELS[r.direction] },
        { label: 'Partida', className: 'w-24 font-mono text-xs', render: (r) => entryTypes.data?.find((t) => t.id === r.entryTypeId)?.code ?? '' },
      ]}
    />
  )
}

export const BankPeriodsScreen = () => (
  <MonthCloseScreen title="Cierre de mes de bancos" url={`${BANK_API}/periods`} permission="bnk.period" blocks="emitir, modificar ni anular documentos bancarios de ese mes" />
)

export const BankSettingsScreen = () => (
  <SettingsForm title="Configuración de bancos" sections={[{
    title: 'Impuesto a operaciones financieras',
    fields: [
      { namespace: 'banking', key: 'liofRate', label: 'Porcentaje', kind: 'text', dated: true, hint: 'Escriba 0 si no se cobra.' },
      { namespace: 'banking', key: 'liofThreshold', label: 'Se sugiere en montos mayores que', kind: 'text', dated: true },
      { namespace: 'banking', key: 'liofAccountId', label: 'Cuenta del impuesto', kind: 'account' },
    ],
  }]} />
)
