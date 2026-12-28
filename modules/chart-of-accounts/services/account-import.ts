import { eq } from 'drizzle-orm'
import type { z } from 'zod'
import {
  ACCOUNT_CODE_MAX, ACCOUNT_TYPES, ACCOUNT_TYPE_LABELS, parseFlag,
  type AccountType, type GlImportResult, type ImportProblem, type chartImportInput,
} from '@accounting/shared'
import { newId, nowIso, type Db } from '@accounting/shared/server'
import { coaAccounts } from '../schema.js'
import type { Audit } from './account-commands.js'
import { loadRows, type AccountRow } from './tree.js'

type Input = z.output<typeof chartImportInput>
type New = {
  row: number; id: string; code: string; name: string
  type: AccountType | null; parentCode: string | null
  isDetail: boolean | null; requiresCostCenter: boolean
}
const MODULE = 'chart-of-accounts'

// '1'..'7' as in the legacy system, or the name of the type.
function parseType(raw: string): AccountType | null | undefined {
  const v = raw.trim().toLowerCase()
  if (!v) return null
  if (/^[1-7]$/.test(v)) return ACCOUNT_TYPES[Number(v) - 1]
  return ACCOUNT_TYPES.find((t) => t === v || ACCOUNT_TYPE_LABELS[t].toLowerCase() === v || t.replace(/s$/, '') === v)
}

// Longest known code that starts `code`.
function prefixParent(code: string, known: (c: string) => boolean): string | null {
  for (let n = code.length - 1; n > 0; n--) if (known(code.slice(0, n))) return code.slice(0, n)
  return null
}

// Loads accounts from a file, parents and children in any order. All or
// nothing: any problem rejects the whole file; `dryRun` only reports.
export function importAccounts(db: Db, empresaId: string, audit: Audit, input: Input): GlImportResult {
  const existing = new Map(loadRows(db, empresaId).map((r) => [r.code, r]))
  const problems: ImportProblem[] = []
  const add = new Map<string, New>()
  const rename: { account: AccountRow; name: string }[] = []
  const seen = new Set<string>()
  let skipped = 0

  for (const r of input.rows) {
    const bad = (message: string) => void problems.push({ row: r.row, message })
    const code = r.code.trim()
    const name = r.name.trim()
    const type = parseType(r.type)
    const isDetail = parseFlag(r.isDetail)
    const costCenter = parseFlag(r.costCenter)
    const parent = r.parentCode.trim()
    if (!code) { bad('Falta el código de la cuenta.'); continue }
    if (code.length > ACCOUNT_CODE_MAX) { bad(`El código ${code} pasa de ${ACCOUNT_CODE_MAX} caracteres.`); continue }
    if (seen.has(code)) { bad(`La cuenta ${code} está repetida en el archivo.`); continue }
    seen.add(code)
    if (!name || name.length > 100) { bad(name ? `El nombre de ${code} pasa de 100 caracteres.` : `La cuenta ${code} no tiene nombre.`); continue }
    const current = existing.get(code)
    if (current) {
      if (input.onExisting === 'error') bad(`La cuenta ${code} ya existe.`)
      else if (input.onExisting === 'renombrar' && current.name !== name) rename.push({ account: current, name })
      else skipped++
      continue
    }
    // Kept even with problems, so that its sub-accounts do not fail for it too.
    add.set(code, {
      row: r.row, id: newId(), code, name, type: type ?? null,
      parentCode: parent === '' || parent === '0' ? null : parent,
      isDetail: isDetail ?? null, requiresCostCenter: costCenter === true,
    })
    if (type === undefined) bad(`Tipo de cuenta inválido: ${r.type}. Use 1 a 7 o el nombre.`)
    if (isDetail === undefined) bad(`"Es detalle" debe ser S o N; dice ${r.isDetail}.`)
    if (costCenter === undefined) bad(`"Centro de costo" debe ser S o N; dice ${r.costCenter}.`)
  }

  const known = (c: string) => add.has(c) || existing.has(c)
  if (input.inferParent) for (const a of add.values()) a.parentCode ??= prefixParent(a.code, known)
  const parents = new Set([...add.values()].map((a) => a.parentCode))
  // Without the column, an account that groups no other is a detail account.
  for (const a of add.values()) a.isDetail ??= !parents.has(a.code)

  // Parents before children; what never resolves is part of a cycle.
  const done = new Map<string, { id: string; level: number; type: AccountType | null }>()
  const order: (New & { parentId: string | null; level: number })[] = []
  function place(a: New): boolean {
    const bad = (message: string) => void problems.push({ row: a.row, message })
    let parent: { id: string; level: number; type: AccountType | null } | null = null
    if (a.parentCode) {
      const old = existing.get(a.parentCode)
      const fresh = add.get(a.parentCode)
      if (!old && fresh && !done.has(a.parentCode)) return false
      parent = old ?? done.get(a.parentCode) ?? null
      if (!parent) bad(`La cuenta padre ${a.parentCode} de ${a.code} no existe ni viene en el archivo.`)
      else if (old && !old.isActive) bad(`La cuenta padre ${a.parentCode} está inactiva.`)
      if ((old ?? fresh)?.isDetail) bad(`La cuenta padre ${a.parentCode} de ${a.code} es de detalle.`)
    }
    const type = a.type ?? parent?.type ?? null
    if (!type) bad(`La cuenta ${a.code} no tiene tipo.`)
    else if (parent?.type && parent.type !== type) bad(`La cuenta ${a.code} es de tipo ${ACCOUNT_TYPE_LABELS[type]} y su padre ${a.parentCode} es ${ACCOUNT_TYPE_LABELS[parent.type]}.`)
    if (a.requiresCostCenter && !a.isDetail) bad(`La cuenta ${a.code} no es de detalle; no puede exigir centro de costo.`)
    const level = (parent?.level ?? 0) + 1
    done.set(a.code, { id: a.id, level, type })
    order.push({ ...a, type, parentId: parent?.id ?? null, level })
    return true
  }
  let pending = [...add.values()]
  while (pending.length) {
    const left = pending.filter((a) => !place(a))
    if (left.length === pending.length) {
      for (const a of left) problems.push({ row: a.row, message: `La cuenta ${a.code} y su padre ${a.parentCode} se señalan entre sí.` })
      break
    }
    pending = left
  }

  problems.sort((a, b) => a.row - b.row)
  const result: GlImportResult = {
    dryRun: input.dryRun, accepted: input.rows.length - new Set(problems.map((p) => p.row)).size,
    problems, created: order.length, updated: rename.length, skipped,
  }
  if (problems.length) return { ...result, created: 0, updated: 0, skipped: 0 }
  if (input.dryRun) return result

  const now = nowIso()
  db.transaction((t) => {
    const tx = t as unknown as Db
    for (const a of order) {
      tx.insert(coaAccounts).values({
        id: a.id, empresaId, code: a.code, name: a.name, type: a.type!, parentId: a.parentId, level: a.level,
        isDetail: a.isDetail!, requiresCostCenter: a.requiresCostCenter, budgetGroupId: null,
        isActive: true, createdAt: now, updatedAt: now,
      }).run()
      audit({ module: MODULE, action: 'crear', entity: 'cuenta', entityId: a.id, detail: { code: a.code, name: a.name, type: a.type, parent: a.parentCode, imported: true } }, tx)
    }
    for (const { account, name } of rename) {
      tx.update(coaAccounts).set({ name, updatedAt: now }).where(eq(coaAccounts.id, account.id)).run()
      audit({ module: MODULE, action: 'modificar', entity: 'cuenta', entityId: account.id, detail: { code: account.code, changes: { name: [account.name, name] }, imported: true } }, tx)
    }
    audit({ module: MODULE, action: 'importar', entity: 'catalogo', entityId: empresaId, detail: { created: order.length, renamed: rename.length, skipped } }, tx)
  })
  return result
}
