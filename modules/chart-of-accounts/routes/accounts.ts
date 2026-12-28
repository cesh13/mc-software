import { Hono } from 'hono'
import { accountInput, accountUpdate, chartImportInput, recodeAccountInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { createAccount, updateAccount } from '../services/account-commands.js'
import { importAccounts } from '../services/account-import.js'
import { recodeAccount } from '../services/account-recode.js'
import { deactivateAccount, reactivateAccount } from '../services/account-state.js'
import { getAccount, getAccountByCode, listAccounts } from '../services/accounts.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('coa.account.view'), (c) => c.json(listAccounts(c.get('db'), c.get('empresaId'), c.req.query())))

// Registered before /:id so "by-code" is not read as an id.
router.get('/by-code/:code', requirePermission('coa.account.view'), (c) =>
  c.json(getAccountByCode(c.get('db'), c.get('empresaId'), c.req.param('code'))),
)

router.get('/:id', requirePermission('coa.account.view'), (c) => c.json(getAccount(c.get('db'), c.get('empresaId'), c.req.param('id'))))

router.post('/', requirePermission('coa.account.create'), async (c) => {
  const input = accountInput.parse(await readJson(c))
  return c.json(createAccount(c.get('db'), c.get('empresaId'), c.get('audit'), input), 201)
})

router.post('/import', requirePermission('coa.import.run'), async (c) => {
  const input = chartImportInput.parse(await readJson(c))
  return c.json(importAccounts(c.get('db'), c.get('empresaId'), c.get('audit'), input))
})

router.patch('/:id', requirePermission('coa.account.update'), async (c) => {
  const input = accountUpdate.parse(await readJson(c))
  const id = c.req.param('id')
  return c.json(updateAccount(c.get('db'), c.get('empresaId'), c.get('audit'), id, input))
})

router.post('/:id/deactivate', requirePermission('coa.account.deactivate'), (c) =>
  c.json(deactivateAccount(c.get('db'), c.get('empresaId'), c.get('audit'), c.req.param('id'))),
)

router.post('/:id/reactivate', requirePermission('coa.account.deactivate'), (c) =>
  c.json(reactivateAccount(c.get('db'), c.get('empresaId'), c.get('audit'), c.req.param('id'))),
)

router.post('/:id/recode', requirePermission('coa.account.recode'), async (c) => {
  const input = recodeAccountInput.parse(await readJson(c))
  return c.json(recodeAccount(c.get('db'), c.get('empresaId'), c.get('audit'), c.req.param('id'), input))
})

export default router
