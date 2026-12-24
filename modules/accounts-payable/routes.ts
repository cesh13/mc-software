import { Hono } from 'hono'
import { apDocumentTypeInput, supplierTermsInput } from '@accounting/shared'
import { catalogRouter, contextFor, periodsRouter, readJson, requirePermission, type ModuleEnv } from '@accounting/shared/server'
import documents from './routes/documents.js'
import { payments, provisions, quedans } from './routes/operations.js'
import reports from './routes/reports.js'
import { documentTypes, listSuppliers, saveTerms } from './services/catalogs.js'

const ctxOf = contextFor('accounts-payable')

// Mounted by the platform at /api/accounts-payable.
const router = new Hono<ModuleEnv>()

router.route('/document-types', catalogRouter('accounts-payable', documentTypes, apDocumentTypeInput, 'ap.config'))
router.get('/suppliers', requirePermission('ap.document.view'), (c) => c.json(listSuppliers(ctxOf(c))))
router.put('/suppliers/:partyId', requirePermission('ap.supplier.manage'), async (c) =>
  c.json(saveTerms(ctxOf(c), c.req.param('partyId'), supplierTermsInput.parse(await readJson(c)))))
router.route('/documents', documents)
router.route('/provisions', provisions)
router.route('/payments', payments)
router.route('/quedans', quedans)
router.route('/reports', reports)
router.route('/periods', periodsRouter('accounts-payable', 'ap', 'ap.period'))

export default router
