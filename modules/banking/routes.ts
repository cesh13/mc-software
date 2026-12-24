import { Hono } from 'hono'
import { bankAccountInput, bankInput, transactionTypeInput } from '@accounting/shared'
import { catalogRouter, periodsRouter, type ModuleEnv } from '@accounting/shared/server'
import documents from './routes/documents.js'
import reconciliation from './routes/reconciliation.js'
import reports from './routes/reports.js'
import { bankAccounts, banks, transactionTypes } from './services/catalogs.js'

// Mounted by the platform at /api/banking.
const router = new Hono<ModuleEnv>()

router.route('/banks', catalogRouter('banking', banks, bankInput, 'bnk.config'))
router.route('/accounts', catalogRouter('banking', bankAccounts, bankAccountInput, 'bnk.config'))
router.route('/transaction-types', catalogRouter('banking', transactionTypes, transactionTypeInput, 'bnk.config'))
router.route('/documents', documents)
router.route('/reconciliation', reconciliation)
router.route('/reports', reports)
router.route('/periods', periodsRouter('banking', 'banking', 'bnk.period'))

export default router
