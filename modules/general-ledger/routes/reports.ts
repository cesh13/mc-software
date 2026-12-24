import { Hono } from 'hono'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import {
  accountLedgerQuery,
  annualCloseInput,
  balanceSheetQuery,
  budgetReportQuery,
  comparativeQuery,
  costCenterBalancesQuery,
  incomeStatementQuery,
  journalQuery,
  statementReportQuery,
  trialBalanceQuery,
} from '@accounting/shared'
import { ctxOf } from '../lib/context.js'
import { trialBalance } from '../services/trial-balance.js'
import { accountLedger } from '../services/account-ledger.js'
import { balanceSheet, incomeStatement, journal } from '../services/statements.js'
import { budgetReport } from '../services/budget-report.js'
import { comparative } from '../services/comparative.js'
import { costCenterBalances } from '../services/cost-center-balances.js'
import { statementReport } from '../services/statement-report.js'
import { applyAnnualClose, previewAnnualClose } from '../services/annual-close.js'

const router = new Hono<ModuleEnv>()

router.use('/reports/*', requirePermission('gl.report.view'))
router.get('/reports/trial-balance', (c) =>
  c.json(trialBalance(ctxOf(c), trialBalanceQuery.parse(c.req.query()))),
)
router.get('/reports/account-ledger', (c) =>
  c.json(accountLedger(ctxOf(c), accountLedgerQuery.parse(c.req.query()))),
)
router.get('/reports/journal', (c) => c.json(journal(ctxOf(c), journalQuery.parse(c.req.query()).period)))
router.get('/reports/balance-sheet', (c) => {
  const q = balanceSheetQuery.parse(c.req.query())
  return c.json(balanceSheet(ctxOf(c), q.period, q.saldos))
})
router.get('/reports/income-statement', (c) => {
  const q = incomeStatementQuery.parse(c.req.query())
  return c.json(incomeStatement(ctxOf(c), q.from, q.to, q.includeClosing))
})

router.get('/reports/budget', (c) => c.json(budgetReport(ctxOf(c), budgetReportQuery.parse(c.req.query()))))
router.get('/reports/statement', (c) => c.json(statementReport(ctxOf(c), statementReportQuery.parse(c.req.query()))))
router.get('/reports/comparative', (c) => c.json(comparative(ctxOf(c), comparativeQuery.parse(c.req.query()))))
router.get('/reports/cost-center-balances', (c) =>
  c.json(costCenterBalances(ctxOf(c), costCenterBalancesQuery.parse(c.req.query()))),
)

// Annual close (cierre anual).
router.use('/annual-close/*', requirePermission('gl.annual_close.run'))
router.post('/annual-close/preview', async (c) =>
  c.json(previewAnnualClose(ctxOf(c), annualCloseInput.parse(await c.req.json()))),
)
router.post('/annual-close/apply', async (c) =>
  c.json(applyAnnualClose(ctxOf(c), annualCloseInput.parse(await c.req.json())), 201),
)

export default router
