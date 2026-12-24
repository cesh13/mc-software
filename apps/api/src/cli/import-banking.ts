import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { importBanking, type BankingImportReport } from '@accounting/legacy-import'
import { openTarget } from './target.js'

const USAGE = `Uso: pnpm --filter @accounting/api legacy:import-banking -- --source <carpeta MCERP>
       [--db <archivo sqlite sin cifrar>] [--siglas <siglas de la empresa>] [--replace]
       [--report <ruta json>] [--user <id>]
Lee de CONTAC: BANCOS, CTABANCO, TMOV, MOVIBAN, COMPROB, PROVEDOR, QUEDAN, NCREDEB, PROVISIO y MOVQUE.
Importe antes la contabilidad y los clientes y proveedores: los movimientos se enlazan con sus partidas.
Sin --db se usa la base de datos cifrada de la plataforma. Detenga la API antes de importar.`

// Counts only: account and document numbers go to --report.
function printSummary(r: BankingImportReport): void {
  console.log(`\nImportación de Bancos y Cuentas por pagar a la empresa ${r.empresa.siglas}`)
  if (r.replaced) console.log(`  reemplazó la importación anterior: ${r.replaced.bank} movimientos bancarios, ${r.replaced.payables} comprobantes`)
  for (const [name, s] of Object.entries(r.source)) console.log(`  fuente ${name}: ${s.live} vigentes, ${s.deleted} borrados omitidos`)
  for (const [name, n] of Object.entries(r.counts)) console.log(`  ${name}: ${n}`)
  for (const [cat, w] of Object.entries(r.warnings)) console.log(`  aviso ${cat}: ${w.count}`)
  if (r.settings.length) console.log(`  configuración de Cuentas por pagar deducida: ${r.settings.length} valores`)
  const p = r.parity
  p.accounts.forEach((a, i) => console.log(`  cuadre cuenta bancaria ${i + 1}: ${a.difference === '0.00' ? 'cuadra' : 'difiere'}; ${a.unlinkedLines} líneas de contabilidad sin movimiento`))
  console.log(`  cuadre: ${p.documentsCompared} comprobantes; ${p.documents.length} con otro saldo; ${p.suppliers.length} proveedores que difieren de su cuenta contable`)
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
  const handle = await openTarget(values.db, ['chart-of-accounts', 'general-ledger', 'parties', 'banking', 'accounts-payable'])
  const report = importBanking(handle, {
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
