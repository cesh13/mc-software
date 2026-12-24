// Income statement templates (legacy "Definir Estado de Resultado"): one engine,
// with a commercial, an industrial or a custom layout. Browser-safe.
import { z } from 'zod'
import { isPeriod } from './period.js'
import type { Money } from './money.js'

const period = z.string().refine(isPeriod, 'Período inválido (AAAA-MM).')
const id = z.string().trim().min(1)

export const STATEMENT_KINDS = ['comercial', 'industrial', 'personalizado'] as const
export type StatementKind = (typeof STATEMENT_KINDS)[number]
export const STATEMENT_KIND_LABELS: Record<StatementKind, string> = {
  comercial: 'Comercial', industrial: 'Industrial', personalizado: 'A la medida',
}

// What a line reads from its accounts. Balances are for the inventories of the
// industrial cost of production.
export const STATEMENT_BASES = ['movimiento', 'saldo_inicial', 'saldo_final'] as const
export type StatementBasis = (typeof STATEMENT_BASES)[number]

const sign = z.union([z.literal(1), z.literal(-1)])
const key = z.string().trim().min(1).max(20)
const label = z.string().trim().min(1, 'Cada renglón lleva un nombre.').max(80, 'El nombre del renglón admite hasta 80 caracteres.')

const titleLine = z.object({ key, kind: z.literal('titulo'), label })
const accountsLine = z.object({
  key, kind: z.literal('cuentas'), label,
  basis: z.enum(STATEMENT_BASES).default('movimiento'),
  // A parent account brings everything below it.
  accounts: z.array(z.object({
    accountId: id,
    sign: sign.default(1),
    percent: z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, 'Porcentaje inválido.')
      .refine((v) => Number(v) > 0 && Number(v) <= 100, 'El porcentaje va de 0.01 a 100.').default('100'),
  })).max(200).default([]),
})
const totalLine = z.object({
  key, kind: z.literal('total'), label,
  // Adds or subtracts lines above it.
  terms: z.array(z.object({ key, sign })).min(1, 'Cada total debe sumar o restar al menos un renglón.').max(100),
})
export const statementLine = z.discriminatedUnion('kind', [titleLine, accountsLine, totalLine])
export type StatementLine = z.output<typeof statementLine>
export type StatementAccountsLine = z.output<typeof accountsLine>
export type StatementTotalLine = z.output<typeof totalLine>

export const statementTemplateInput = z.object({
  name: z.string().trim().min(1, 'Escriba el nombre del formato.').max(60),
  kind: z.enum(STATEMENT_KINDS),
  lines: z.array(statementLine).min(1, 'El formato no tiene renglones.').max(100),
  // Line shown as 100 % in the percentage column (usually net sales).
  baseKey: key.nullish(),
}).superRefine((t, ctx) => {
  const seen = new Set<string>()
  const amounts = new Set<string>()
  t.lines.forEach((l, i) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', path: ['lines', i], message })
    if (seen.has(l.key)) fail(`El renglón "${l.label}" está repetido.`)
    if (l.kind === 'total') {
      if (l.terms.some((x) => !amounts.has(x.key))) fail(`"${l.label}" solo puede sumar renglones que estén arriba.`)
      if (new Set(l.terms.map((x) => x.key)).size !== l.terms.length) fail(`"${l.label}" suma dos veces el mismo renglón.`)
    }
    if (l.kind === 'cuentas' && new Set(l.accounts.map((a) => a.accountId)).size !== l.accounts.length) {
      fail(`"${l.label}" tiene una cuenta repetida.`)
    }
    seen.add(l.key)
    if (l.kind !== 'titulo') amounts.add(l.key)
  })
  if (!t.lines.some((l) => l.kind === 'total')) {
    ctx.addIssue({ code: 'custom', path: ['lines'], message: 'El último total del formato es la utilidad; agregue al menos uno.' })
  }
  if (t.baseKey && !amounts.has(t.baseKey)) ctx.addIssue({ code: 'custom', path: ['baseKey'], message: 'El renglón base de los porcentajes no existe.' })
})
export type StatementTemplateInput = z.input<typeof statementTemplateInput>
export type StatementTemplate = {
  id: string; name: string; kind: StatementKind; lines: StatementLine[]; baseKey: string | null; updatedAt: string
}

export const STATEMENT_VIEWS = ['total', 'mensual', 'comparativo'] as const
export type StatementView = (typeof STATEMENT_VIEWS)[number]
export const statementReportQuery = z.object({
  templateId: id, from: period, to: period,
  view: z.enum(STATEMENT_VIEWS).default('total'),
  // Only for 'comparativo'.
  baseFrom: period.optional(), baseTo: period.optional(),
})
export type StatementReportQuery = z.input<typeof statementReportQuery>

export const STATEMENT_ISSUES = ['falta', 'repetida', 'parcial', 'signo'] as const
export type StatementIssue = (typeof STATEMENT_ISSUES)[number]
export type StatementReport = {
  template: { id: string; name: string; kind: StatementKind }
  // 'mensual' ends with a column for the whole range.
  columns: { from: string; to: string }[]
  lines: {
    key: string; kind: StatementLine['kind']; label: string
    amounts: Money[]
    // Of the base line; null without one or when it is zero.
    percents: (string | null)[]
    accounts: { accountId: string; code: string; name: string; amounts: Money[] }[]
  }[]
  // Control over the first range: the last total against ingresos − gastos.
  check: {
    result: Money; ledgerResult: Money; difference: Money
    // Income and expense accounts with movement that the template counts wrong.
    accounts: { code: string; name: string; amount: Money; issue: StatementIssue }[]
  }
}

// Starting points: the usual lines, without accounts (every chart is different).
const acc = (k: string, l: string, basis: StatementBasis = 'movimiento'): StatementLine =>
  ({ key: k, kind: 'cuentas', label: l, basis, accounts: [] })
const tot = (k: string, l: string, ...terms: string[]): StatementLine =>
  ({ key: k, kind: 'total', label: l, terms: terms.map((t) => (t.startsWith('-') ? { key: t.slice(1), sign: -1 } : { key: t, sign: 1 })) })
const title = (k: string, l: string): StatementLine => ({ key: k, kind: 'titulo', label: l })

const operating: StatementLine[] = [
  title('t_op', 'Gastos de operación'),
  acc('gventa', 'Gastos de venta'),
  acc('gadmin', 'Gastos de administración'),
  tot('gop', 'Total gastos de operación', 'gventa', 'gadmin'),
  tot('uop', 'Utilidad de operación', 'ubruta', '-gop'),
  acc('oing', 'Más: otros ingresos'),
  acc('gfin', 'Menos: gastos financieros'),
  acc('ogas', 'Menos: otros gastos'),
  tot('uai', 'Utilidad antes de impuesto', 'uop', 'oing', '-gfin', '-ogas'),
  acc('isr', 'Menos: impuesto sobre la renta'),
  tot('uneta', 'Utilidad o pérdida del ejercicio', 'uai', '-isr'),
]
const sales: StatementLine[] = [
  acc('ventas', 'Ventas'),
  acc('devol', 'Menos: devoluciones y rebajas sobre ventas'),
  tot('vnetas', 'Ventas netas', 'ventas', '-devol'),
]

export const STATEMENT_MODELS: Record<StatementKind, { lines: StatementLine[]; baseKey: string | null }> = {
  comercial: {
    baseKey: 'vnetas',
    lines: [...sales, acc('costo', 'Menos: costo de ventas'), tot('ubruta', 'Utilidad bruta', 'vnetas', '-costo'), ...operating],
  },
  industrial: {
    baseKey: 'vnetas',
    lines: [
      title('t_cp', 'Costo de producción'),
      acc('mpi', 'Inventario inicial de materia prima', 'saldo_inicial'),
      acc('mpc', 'Más: compras de materia prima'),
      acc('mpf', 'Menos: inventario final de materia prima', 'saldo_final'),
      tot('mpu', 'Materia prima utilizada', 'mpi', 'mpc', '-mpf'),
      acc('mod', 'Más: mano de obra directa'),
      acc('cif', 'Más: gastos de fabricación'),
      acc('ppi', 'Más: inventario inicial de productos en proceso', 'saldo_inicial'),
      acc('ppf', 'Menos: inventario final de productos en proceso', 'saldo_final'),
      tot('cprod', 'Costo de producción', 'mpu', 'mod', 'cif', 'ppi', '-ppf'),
      acc('pti', 'Más: inventario inicial de productos terminados', 'saldo_inicial'),
      acc('ptf', 'Menos: inventario final de productos terminados', 'saldo_final'),
      tot('cventa', 'Costo de ventas', 'cprod', 'pti', '-ptf'),
      title('t_er', 'Resultados'),
      ...sales,
      tot('ubruta', 'Utilidad bruta', 'vnetas', '-cventa'),
      ...operating,
    ],
  },
  personalizado: {
    baseKey: null,
    lines: [acc('r1', 'Ingresos'), acc('r2', 'Menos: gastos'), tot('r3', 'Utilidad o pérdida del período', 'r1', '-r2')],
  },
}
