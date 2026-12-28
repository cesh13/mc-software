import { Hono } from 'hono'
import { TAX_BOOKS, incomeCodeInput, taxPeriodQuery, taxRangeQuery, taxYearQuery, type TaxBook } from '@accounting/shared'
import { RuleError, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { annexRuns, buildAnnex, generateAnnex, listAnnexes } from '../services/annexes/index.js'
import { bookReport } from '../services/books.js'
import { incomeByPerson, listIncomeCodes, saveIncomeCode } from '../services/income.js'
import { monthSummary } from '../services/summary.js'
import { readJson } from './body.js'

function bookParam(v: string): TaxBook {
  if (!(TAX_BOOKS as readonly string[]).includes(v)) throw new RuleError('El libro no existe.', 404, 'not_found')
  return v as TaxBook
}

export const books = new Hono<ModuleEnv>()
books.get('/:book', requirePermission('tax.book.view'), (c) =>
  c.json(bookReport(ctxOf(c), bookParam(c.req.param('book')), taxRangeQuery.parse(c.req.query()))))

export const summary = new Hono<ModuleEnv>()
summary.get('/', requirePermission('tax.book.view'), (c) => c.json(monthSummary(ctxOf(c), taxPeriodQuery.parse(c.req.query()).period)))

export const income = new Hono<ModuleEnv>()
income.get('/by-person', requirePermission('tax.book.view'), (c) => c.json(incomeByPerson(ctxOf(c), taxYearQuery.parse(c.req.query()).year)))
income.get('/codes', requirePermission('tax.entry.view'), (c) => c.json(listIncomeCodes(ctxOf(c))))
income.put('/codes', requirePermission('tax.income_code.manage'), async (c) =>
  c.json(saveIncomeCode(ctxOf(c), incomeCodeInput.parse(await readJson(c)))))

export const annexes = new Hono<ModuleEnv>()
annexes.get('/', requirePermission('tax.annex.view'), (c) => c.json(listAnnexes()))
annexes.get('/runs', requirePermission('tax.annex.view'), (c) => c.json(annexRuns(ctxOf(c), taxPeriodQuery.parse(c.req.query()).period)))
annexes.get('/:id', requirePermission('tax.annex.view'), (c) =>
  c.json(buildAnnex(ctxOf(c), c.req.param('id'), taxPeriodQuery.parse(c.req.query()).period)))
annexes.post('/:id/generate', requirePermission('tax.annex.export'), async (c) =>
  c.json(generateAnnex(ctxOf(c), c.req.param('id'), taxPeriodQuery.parse(await readJson(c)).period)))
