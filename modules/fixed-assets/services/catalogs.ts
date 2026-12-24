import type { FaCategory, FaCustodian, FaLocation } from '@accounting/shared'
import { faAssets, faCategories, faCustodians, faLocations } from '../schema.js'
import { catalog } from './catalog-crud.js'
import { assertAccounts } from './common.js'

export const categories = catalog<FaCategory>({
  table: faCategories as never, entity: 'clasificacion', noun: 'una clasificación', label: 'La clasificación',
  assetColumn: faAssets.categoryId,
  validate: (ctx, input, before) => assertAccounts(ctx, input, before),
})

export const locations = catalog<FaLocation>({
  table: faLocations as never, entity: 'area', noun: 'un área', label: 'El área', assetColumn: faAssets.locationId,
})

export const custodians = catalog<FaCustodian>({
  table: faCustodians as never, entity: 'responsable', noun: 'un responsable', label: 'El responsable',
  assetColumn: faAssets.custodianId,
})
