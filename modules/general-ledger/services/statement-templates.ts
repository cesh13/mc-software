import { and, asc, eq } from 'drizzle-orm'
import { RuleError, newId, nowIso } from '@accounting/shared/server'
import type { StatementTemplate, statementTemplateInput } from '@accounting/shared'
import type { z } from 'zod'
import { glStatementTemplates as s } from '../schema.js'
import { auditIn, inTx, type Ctx } from '../lib/context.js'
import { Chart } from './accounts.js'

const cols = { id: s.id, name: s.name, kind: s.kind, lines: s.lines, baseKey: s.baseKey, updatedAt: s.updatedAt }
const live = (ctx: Ctx) => and(eq(s.empresaId, ctx.empresaId), eq(s.isActive, true))

export function listTemplates(ctx: Ctx): StatementTemplate[] {
  return ctx.db.select(cols).from(s).where(live(ctx)).orderBy(asc(s.name)).all()
}

export function getTemplate(ctx: Ctx, id: string): StatementTemplate {
  const row = ctx.db.select(cols).from(s).where(and(live(ctx), eq(s.id, id))).get()
  if (!row) throw new RuleError('El formato no existe.', 404, 'template_not_found')
  return row
}

export function saveTemplate(ctx: Ctx, id: string | null, input: z.output<typeof statementTemplateInput>): StatementTemplate {
  const savedId = inTx(ctx, (tx) => {
    const before = id ? getTemplate(tx, id) : null
    const name = input.name.toLowerCase()
    if (listTemplates(tx).some((t) => t.id !== id && t.name.toLowerCase() === name)) {
      throw new RuleError(`Ya existe el formato "${input.name}".`, 409, 'template_name_taken')
    }
    const chart = Chart.load(tx)
    for (const line of input.lines) {
      if (line.kind === 'cuentas' && line.accounts.some((a) => !chart.byId.has(a.accountId))) {
        throw new RuleError(`"${line.label}" usa una cuenta que no existe.`, 400, 'account_not_found')
      }
    }
    const now = nowIso()
    const values = { name: input.name, kind: input.kind, lines: input.lines, baseKey: input.baseKey ?? null, updatedAt: now }
    const target = id ?? newId()
    if (id) tx.db.update(s).set(values).where(eq(s.id, id)).run()
    else tx.db.insert(s).values({ id: target, empresaId: ctx.empresaId, ...values, createdBy: ctx.userId, createdAt: now }).run()
    auditIn(tx, id ? 'modificar' : 'crear', 'statement_template', target, { before, after: values })
    return target
  })
  return getTemplate(ctx, savedId)
}

export function deactivateTemplate(ctx: Ctx, id: string): void {
  inTx(ctx, (tx) => {
    const row = getTemplate(tx, id)
    tx.db.update(s).set({ isActive: false, updatedAt: nowIso() }).where(eq(s.id, id)).run()
    auditIn(tx, 'desactivar', 'statement_template', id, { name: row.name })
  })
}
