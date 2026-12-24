import type { SourceTableInfo, SqlHandle } from '../contac/types.js'
import type { ReattributeReport } from '../common/reattribute.js'

export type FixedAssetsImportOptions = {
  // The MCERP root folder: holds AFIJO64/. The ledger (CONTAC) must be imported already.
  sourceRoot: string
  empresaId?: string
  siglas?: string
  // Delete this empresa's previously imported fixed assets first (captured ones stay).
  replace?: boolean
  userId?: string
  now?: string
}

// What the import found, by kind; the values are keys (asset codes, months), never row data.
export const ISSUES = [
  'cuenta_no_encontrada', 'catalogo_no_encontrado', 'proveedor_no_encontrado', 'codigo_repetido',
  'sin_fecha_de_compra', 'sin_vida_util', 'valor_invalido', 'cuota_distinta', 'no_depreciable_con_lineas', 'acumulado_ficha_distinto',
  'depreciado_de_mas', 'linea_sin_activo', 'linea_repetida', 'mes_con_varias_partidas', 'partida_no_encontrada',
  'partida_distinta', 'partida_con_lineas_manuales', 'libro_mas_reciente', 'codigo_solo_en_libro', 'tabla_faltante',
] as const
export type Issue = (typeof ISSUES)[number]

export type FixedAssetsImportReport = {
  empresa: { id: string; siglas: string }
  replaced: { assets: number; runs: number } | null
  source: Record<string, SourceTableInfo>
  counts: { categories: number; locations: number; custodians: number; assets: number; runs: number; lines: number; depreciated: string }
  issues: Record<Issue, string[]>
  // Σ stored accumulated of the assets versus Σ of the lines (control total).
  control: { storedAccumulated: string; lines: string }
  reattributed: ReattributeReport | null
}

export function newFixedAssetsReport(): FixedAssetsImportReport {
  return {
    empresa: { id: '', siglas: '' }, replaced: null, source: {},
    counts: { categories: 0, locations: 0, custodians: 0, assets: 0, runs: 0, lines: 0, depreciated: '0.00' },
    issues: Object.fromEntries(ISSUES.map((k) => [k, [] as string[]])) as Record<Issue, string[]>,
    control: { storedAccumulated: '0.00', lines: '0.00' }, reattributed: null,
  }
}

export type FaCtx = {
  db: SqlHandle
  empresaId: string
  userId: string
  now: string
  report: FixedAssetsImportReport
}

export function issue(ctx: Pick<FaCtx, 'report'>, kind: Issue, key: string): void {
  const list = ctx.report.issues[kind]
  if (!list.includes(key)) list.push(key)
}
