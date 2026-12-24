import { Decimal } from 'decimal.js'
import { compareMoney, monthlyDepreciation, toMoney } from '@accounting/shared'
import { newId } from '../contac/context.js'
import { str, type Row } from '../contac/source.js'
import { importCatalog, type CatalogIds } from './catalogs.js'
import { codeOf, decimal, type FaSource } from './source.js'
import { issue, type FaCtx } from './types.js'

export type ImportedAsset = { id: string; code: string; depreciable: boolean; toDepreciate: string; storedAccumulated: string }

type Lookups = {
  accounts: Map<string, string>
  centers: Map<string, string>
  suppliers: Map<string, string>
  categories: CatalogIds
  locations: CatalogIds
  custodians: CatalogIds
}

export function codeMap(ctx: FaCtx, table: string): Map<string, string> {
  const rows = ctx.db.prepare(`SELECT id, code FROM ${table} WHERE empresa_id = ?`).all(ctx.empresaId) as { id: string; code: string }[]
  return new Map(rows.map((r) => [r.code.toUpperCase(), r.id]))
}

// Party imported from PROVEDOR (any copy) with that code: it may have received another code.
function supplierMap(ctx: FaCtx): Map<string, string> {
  const out = new Map<string, string>()
  const rows = ctx.db.prepare('SELECT id, legacy_refs FROM pty_parties WHERE empresa_id = ? AND legacy_refs IS NOT NULL').all(ctx.empresaId) as
    { id: string; legacy_refs: string }[]
  // AFIJO64 opened the INV64 copy first (integracion-legado §7).
  for (const table of ['INV64.PROVEDOR', 'CONTAC.PROVEDOR']) {
    for (const r of rows) {
      for (const ref of JSON.parse(r.legacy_refs) as { table: string; key: string }[]) {
        const code = ref.key.toUpperCase()
        if (ref.table === table && !out.has(code)) out.set(code, r.id)
      }
    }
  }
  return out
}

const account = (ctx: FaCtx, l: Lookups, asset: string, raw: unknown): string | null => {
  const code = codeOf(raw)
  if (!code) return null
  const id = l.accounts.get(code)
  if (!id) issue(ctx, 'cuenta_no_encontrada', `${code} (activo ${asset})`)
  return id ?? null
}

// Cost, residual and life. VRESIDUAL is N(2,0) and overflows: the residual is always
// cost − VDEPRE (business-rules §3.3; matches the stored amount in every asset checked).
function figures(ctx: FaCtx, code: string, r: Row) {
  const cost = decimal(r['vcompra'])
  if (!cost || cost.lte(0)) issue(ctx, 'valor_invalido', code)
  const total = Decimal.max(cost ?? 0, 0)
  const toDepreciate = Decimal.min(Decimal.max(decimal(r['vdepre']) ?? total, 0), total)
  const months = (decimal(r['nanos']) ?? new Decimal(0)).mul(12).round().toNumber()
  const flagged = str(r['activod']) !== '2'
  const depreciable = flagged && months > 0 && toDepreciate.gt(0)
  if (flagged && !depreciable) issue(ctx, 'sin_vida_util', code)
  // Nothing to depreciate (land): no residual, which would otherwise equal the cost.
  const salvage = toDepreciate.isZero() ? toDepreciate : total.minus(toDepreciate)
  const values = { cost: toMoney(total), salvage: toMoney(salvage), life: months > 0 ? months : null, depreciable }
  if (values.life) {
    const monthly = monthlyDepreciation({
      cost: values.cost, salvage: values.salvage, lifeMonths: values.life, anchorAccumulated: '0.00', anchorInstallments: 0,
    })
    if (compareMoney(monthly, decimal(r['cuotadep']) ?? 0) !== 0) issue(ctx, 'cuota_distinta', code)
  }
  return { ...values, toDepreciate: toMoney(toDepreciate) }
}

const INSERT = `INSERT INTO fa_assets (id, empresa_id, code, name, category_id, location_id, custodian_id, cost_center_id, supplier_id,
    model, serial, warranty, notes, acquisition_date, acquisition_cost, salvage_value, is_depreciable, useful_life_months,
    asset_account_id, accum_account_id, expense_account_id, loss_account_id, is_active, legacy_key, legacy_supplier, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`

// ACTIVO → fa_assets. The stored counters (VACUMULA, SALDODEPRE…) are not imported.
export function importAssets(ctx: FaCtx, src: FaSource): Map<string, ImportedAsset> {
  const l: Lookups = {
    accounts: codeMap(ctx, 'coa_accounts'), centers: codeMap(ctx, 'gl_cost_centers'), suppliers: supplierMap(ctx),
    categories: importCatalog(ctx, src, 'CLASIFI'), locations: importCatalog(ctx, src, 'CCOSTOA'),
    custodians: importCatalog(ctx, src, 'EMPLEADO'),
  }
  const taken = codeMap(ctx, 'fa_assets')
  const insert = ctx.db.prepare(INSERT)
  const out = new Map<string, ImportedAsset>()
  // First month with depreciation, to date an asset that has no purchase date.
  const firstMonth = new Map<string, string>()
  for (const m of src.MOVDEPRE) {
    const code = codeOf(m['codigoa'])
    const month = str(m['salfec'])
    if (/^\d{6}$/.test(month) && month < (firstMonth.get(code) ?? '999999')) firstMonth.set(code, month)
  }
  for (const r of src.ACTIVO) {
    const code = codeOf(r['codigoa'])
    if (!code) continue
    if (taken.has(code)) {
      issue(ctx, 'codigo_repetido', code)
      continue
    }
    const f = figures(ctx, code, r)
    let date = typeof r['fechacom'] === 'string' ? r['fechacom'] : null
    if (!date) {
      issue(ctx, 'sin_fecha_de_compra', code)
      const month = firstMonth.get(code)
      date = month ? `${month.slice(0, 4)}-${month.slice(4)}-01` : ctx.now.slice(0, 10)
    }
    const centerCode = codeOf(r['ccostoc'])
    const center = l.centers.get(centerCode) ?? null
    if (centerCode && !center) issue(ctx, 'catalogo_no_encontrado', `Centro de costo ${centerCode} (activo ${code})`)
    const supplierCode = codeOf(r['proveedor'])
    const supplier = l.suppliers.get(supplierCode) ?? null
    if (supplierCode && !supplier) issue(ctx, 'proveedor_no_encontrado', supplierCode)
    const id = newId()
    const text = (field: string) => str(r[field]) || null
    insert.run(
      id, ctx.empresaId, code, str(r['descrip']) || code, l.categories.ensure(codeOf(r['codigoc']) || 'SC', code),
      l.locations.ensure(codeOf(r['ccosto']), code), l.custodians.ensure(codeOf(r['empleado']), code), center, supplier,
      text('modelo'), text('serie'), text('garantia'), text('observacio'), date, f.cost, f.salvage, f.depreciable ? 1 : 0, f.life,
      account(ctx, l, code, r['ctaactivo']), account(ctx, l, code, r['ctadepre']), account(ctx, l, code, r['ctagasto']),
      account(ctx, l, code, r['ctaperaf']), code, supplier ? null : supplierCode || null, ctx.now, ctx.now,
    )
    taken.set(code, id)
    ctx.report.counts.assets++
    out.set(code, {
      id, code, depreciable: f.depreciable, toDepreciate: f.toDepreciate, storedAccumulated: toMoney(decimal(r['vacumula']) ?? 0),
    })
  }
  return out
}
