import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { importFixedAssets, type FixedAssetsImportReport } from '@accounting/legacy-import'
import { openTarget } from './target.js'

const USAGE = `Uso: pnpm --filter @accounting/api legacy:import-fixed-assets -- --source <carpeta MCERP>
       [--db <archivo sqlite sin cifrar>] [--siglas <siglas de la empresa>] [--replace]
       [--report <ruta json>] [--user <id>]
Lee AFIJO64 (ACTIVO, MOVDEPRE, CLASIFI, CCOSTOa, EMPLEADO). Importe antes CONTAC y los terceros.
Sin --db se usa la base de datos cifrada de la plataforma. Detenga la API antes de importar.`

// Counts only: the full report (codes and months of every finding) goes to --report.
function printSummary(r: FixedAssetsImportReport): void {
  console.log(`\nImportación de activo fijo a la empresa ${r.empresa.siglas}`)
  if (r.replaced) console.log(`  reemplazó la importación anterior: ${r.replaced.assets} activos y ${r.replaced.runs} meses`)
  for (const [name, s] of Object.entries(r.source)) {
    console.log(`  fuente ${name}: ${s.live} vigentes, ${s.deleted} borrados omitidos, ${s.encoding}`)
  }
  const c = r.counts
  console.log(`  activos: ${c.assets}; clasificaciones: ${c.categories}; áreas: ${c.locations}; responsables: ${c.custodians}`)
  console.log(`  meses depreciados: ${c.runs}; cuotas: ${c.lines}; total depreciado: ${c.depreciated}`)
  console.log(`  control: acumulado en las fichas ${r.control.storedAccumulated}; suma de las cuotas ${r.control.lines}`)
  console.log(`  partidas entregadas a Activo fijo: ${r.reattributed?.updated ?? 0}`)
  for (const [kind, keys] of Object.entries(r.issues)) if (keys.length) console.log(`  aviso ${kind}: ${keys.length}`)
}

export async function main(argv: string[]): Promise<number> {
  const args = argv.filter((a, i) => !(a === '--' && i === argv.indexOf('--')))
  const { values } = parseArgs({
    args,
    options: {
      source: { type: 'string' }, db: { type: 'string' }, report: { type: 'string' },
      user: { type: 'string' }, siglas: { type: 'string' }, replace: { type: 'boolean', default: false },
    },
  })
  if (!values.source) {
    console.error(USAGE)
    return 2
  }
  const handle = await openTarget(values.db, ['parties', 'fixed-assets'])
  const report = importFixedAssets(handle, {
    sourceRoot: path.resolve(values.source), replace: values.replace, userId: values.user, siglas: values.siglas,
  })
  printSummary(report)
  if (values.report) {
    mkdirSync(path.dirname(path.resolve(values.report)), { recursive: true })
    writeFileSync(values.report, JSON.stringify(report, null, 2))
    console.log(`\nInforme completo: ${values.report}`)
  }
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: unknown) => {
      console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
      process.exit(1)
    },
  )
}
