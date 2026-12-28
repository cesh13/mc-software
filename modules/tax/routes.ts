import { Hono } from 'hono'
import type { ModuleEnv } from '@accounting/shared/server'
import entries from './routes/entries.js'
import periods from './routes/periods.js'
import { annexes, books, income, summary } from './routes/reports.js'

// Mounted by the platform at /api/tax.
const router = new Hono<ModuleEnv>()

router.route('/entries', entries)
router.route('/books', books)
router.route('/summary', summary)
router.route('/income', income)
router.route('/annexes', annexes)
router.route('/periods', periods)

export default router
