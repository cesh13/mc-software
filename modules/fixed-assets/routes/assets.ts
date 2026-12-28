import { Hono } from 'hono'
import { faAssetInput, faAssetListQuery, faAssetUpdate, faRetireInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { getAsset, listAssets, suggestCode } from '../services/assets-read.js'
import { reactivateAsset, retireAsset } from '../services/assets-retire.js'
import { createAsset, updateAsset } from '../services/assets-write.js'
import { assetSchedule } from '../services/schedule.js'
import { readJson } from './body.js'

const router = new Hono<ModuleEnv>()

router.get('/', requirePermission('fa.asset.view'), (c) => c.json(listAssets(ctxOf(c), faAssetListQuery.parse(c.req.query()))))
router.get('/next-code', requirePermission('fa.asset.view'), (c) => c.json({ code: suggestCode(ctxOf(c), c.req.query('prefix') ?? '') }))
router.get('/:id', requirePermission('fa.asset.view'), (c) => c.json(getAsset(ctxOf(c), c.req.param('id'))))
router.get('/:id/schedule', requirePermission('fa.asset.view'), (c) => c.json(assetSchedule(ctxOf(c), c.req.param('id'))))

router.post('/', requirePermission('fa.asset.manage'), async (c) =>
  c.json(createAsset(ctxOf(c), faAssetInput.parse(await readJson(c))), 201))
router.patch('/:id', requirePermission('fa.asset.manage'), async (c) =>
  c.json(updateAsset(ctxOf(c), c.req.param('id'), faAssetUpdate.parse(await readJson(c)))))
router.post('/:id/retire', requirePermission('fa.asset.retire'), async (c) =>
  c.json(retireAsset(ctxOf(c), c.req.param('id'), faRetireInput.parse(await readJson(c)))))
router.post('/:id/reactivate', requirePermission('fa.asset.retire'), (c) => c.json(reactivateAsset(ctxOf(c), c.req.param('id'))))

export default router
