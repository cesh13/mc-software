'use client'

import { Trash2 } from 'lucide-react'
import { STATEMENT_BASES, type StatementBasis, type StatementLine } from '@accounting/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/form'
import { AccountPicker } from '../AccountPicker'
import { useAccounts } from '../coa/use-coa'

const BASIS_LABELS: Record<StatementBasis, string> = {
  movimiento: 'Movimiento del período',
  saldo_inicial: 'Saldo al inicio del período',
  saldo_final: 'Saldo al final del período',
}
type Of<K extends StatementLine['kind']> = Extract<StatementLine, { kind: K }>

// Right-hand panel: what one line of the format shows.
export function LineEditor({ line, above, onChange }: {
  line: StatementLine
  // Lines a total can use.
  above: StatementLine[]
  onChange: (line: StatementLine) => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-gray-200 bg-gray-50 p-3">
      <Field label="Texto del renglón">
        <Input value={line.label} maxLength={80} autoFocus={!line.label} onChange={(e) => onChange({ ...line, label: e.target.value })} />
      </Field>
      {line.kind === 'cuentas' && <AccountsPart line={line} onChange={onChange} />}
      {line.kind === 'total' && <TermsPart line={line} above={above} onChange={onChange} />}
      {line.kind === 'titulo' && <p className="text-xs text-gray-500">Un título solo separa secciones; no lleva monto.</p>}
    </div>
  )
}

function AccountsPart({ line, onChange }: { line: Of<'cuentas'>; onChange: (l: StatementLine) => void }) {
  const { byId } = useAccounts()
  const patch = (id: string, change: Partial<Of<'cuentas'>['accounts'][number]>) =>
    onChange({ ...line, accounts: line.accounts.map((a) => (a.accountId === id ? { ...a, ...change } : a)) })
  return (
    <>
      <Field label="Toma de las cuentas">
        <Select value={line.basis} onChange={(e) => onChange({ ...line, basis: e.target.value as StatementBasis })}>
          {STATEMENT_BASES.map((b) => <option key={b} value={b}>{BASIS_LABELS[b]}</option>)}
        </Select>
      </Field>
      <div>
        <span className="text-xs font-medium uppercase tracking-wide text-gray-500">Cuentas</span>
        {line.accounts.length === 0 && <p className="py-1 text-sm text-amber-700">Todavía no tiene cuentas: saldrá en cero.</p>}
        <ul className="divide-y divide-gray-200">
          {line.accounts.map((a) => {
            const account = byId.get(a.accountId)
            const name = account ? `${account.code} - ${account.name}` : 'Cuenta no encontrada'
            return (
              <li key={a.accountId} className="flex items-center gap-2 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                <Select aria-label={`Operación de ${name}`} className="!w-20" value={a.sign} onChange={(e) => patch(a.accountId, { sign: e.target.value === '1' ? 1 : -1 })}>
                  <option value={1}>Suma</option>
                  <option value={-1}>Resta</option>
                </Select>
                <Input aria-label={`Porcentaje de ${name}`} title="Parte de la cuenta que va en este renglón" className="!w-16 text-right" value={a.percent} onChange={(e) => patch(a.accountId, { percent: e.target.value })} />
                <span aria-hidden>%</span>
                <Button size="sm" aria-label={`Quitar ${name}`} onClick={() => onChange({ ...line, accounts: line.accounts.filter((x) => x.accountId !== a.accountId) })}>
                  <Trash2 size={13} />
                </Button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="statement-account" className="text-xs font-medium uppercase tracking-wide text-gray-500">Agregar cuenta</label>
        <AccountPicker
          key={line.accounts.length}
          id="statement-account"
          value={null}
          onChange={(a) => {
            if (a && !line.accounts.some((x) => x.accountId === a.id)) {
              onChange({ ...line, accounts: [...line.accounts, { accountId: a.id, sign: 1, percent: '100' }] })
            }
          }}
        />
        <p className="text-xs text-gray-500">Al elegir una cuenta que agrupa a otras se incluyen todas las que tiene debajo.</p>
      </div>
    </>
  )
}

function TermsPart({ line, above, onChange }: { line: Of<'total'>; above: StatementLine[]; onChange: (l: StatementLine) => void }) {
  const usable = above.filter((l) => l.kind !== 'titulo')
  function set(key: string, value: string) {
    const rest = line.terms.filter((t) => t.key !== key)
    onChange({ ...line, terms: value === '' ? rest : [...rest, { key, sign: value === '1' ? 1 : -1 }] })
  }
  return (
    <div>
      <span className="text-xs font-medium uppercase tracking-wide text-gray-500">Se calcula con los renglones de arriba</span>
      {usable.length === 0 && <p className="py-1 text-sm text-amber-700">No hay renglones con monto arriba de este.</p>}
      <ul className="divide-y divide-gray-200">
        {usable.map((l) => (
          <li key={l.key} className="flex items-center gap-2 py-1 text-sm">
            <span className="min-w-0 flex-1 truncate">{l.label || '(sin texto)'}</span>
            <Select aria-label={`Operación de ${l.label}`} className="!w-24" value={line.terms.find((t) => t.key === l.key)?.sign ?? ''} onChange={(e) => set(l.key, e.target.value)}>
              <option value="">—</option>
              <option value={1}>Suma</option>
              <option value={-1}>Resta</option>
            </Select>
          </li>
        ))}
      </ul>
    </div>
  )
}
