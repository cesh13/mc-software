import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { importInventory, type InventoryImportReport } from '@accounting/legacy-import'
import { openTarget } from './target.js'

const USAGE = `Uso: pnpm --filter @accounting/api legacy:import-inventory -- --source <carpeta MCERP>
       [--db <archivo sqlite sin cifrar>] [--siglas <siglas de la empresa>] [--replace]
       [--report <ruta json>] [--user <id>]
Lee INV64: ARTICULO, BODEGAS, TABLA, CONCEPTO, DATAMOV, MOVIMIEN y CIERRE, y compara contra MESES, BODMES y SALDOLO.
Importe antes la contabilidad y los clientes y proveedores, para enlazar cuentas y proveedores.
Sin --db se usa la base de datos cifrada de la plataforma. Detenga la API antes de importar.`

// Counts only: product codes and keys go to --report.
function printSummary(r: InventoryImportReport): void {
  console.log(`\nImportación de inventario a la empresa ${r.empresa.siglas}`)
  if (r.replaced) console.log(`  reemplazó la importación anterior: ${r.replaced.documents} documentos, ${r.replaced.movements} movimientos`)
  for (const [name, s] of Object.entries(r.source)) console.log(`  fuente ${name}: ${s.live} vigentes, ${s.deleted} borrados omitidos`)
  for (const [name, n] of Object.entries(r.counts)) console.log(`  ${name}: ${n}`)
  for (const c of r.concepts) console.log(`  concepto ${c.concept} (${c.direction === 'in' ? 'entrada' : 'salida'}) → ${c.type}: ${c.movements} movimientos`)
  for (const [cat, w] of Object.entries(r.warnings)) console.log(`  aviso ${cat}: ${w.count}`)
  const p = r.parity
  console.log(`  cuadre: ${p.itemsCompared} productos; ${p.quantityDifferences.length} con otra existencia, ${p.costDifferences.length} con otro costo, ${p.residues.length} con valor sin existencia`)
  for (const b of p.balances) {
    console.log(`  cuadre ${b.table}: ${b.rowsCompared} saldos; ${b.quantityMismatches} difieren en existencia, ${b.valueMismatches ?? '-'} en valor; ${b.latestMismatches} en su último mes`)
  }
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
  const handle = await openTarget(values.db, ['chart-of-accounts', 'general-ledger', 'parties', 'inventory'])
  const report = importInventory(handle, {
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
