import { addMoney, subMoney } from '@accounting/shared'
import type { Ctx } from '../../lib/context.js'
import { fullName, type EmployeeRow } from '../employees.js'
import { byEmployee, ofKeys, ofLine, paidLines, total, type PaidLine } from '../history.js'
import { cents, cleanName, digitsOnly, type FileDraft } from './csv.js'

type Annual = { earned: string; bonus: string; withheld: string; exempt: string; taxedAguinaldo: string; isss: string; afp: string; subject: string }

function amounts(g: PaidLine[]): Annual {
  const isss = ofKeys(g, 'ISSS')
  const afp = ofKeys(g, 'AFP')
  const bonus = total(g.flatMap((x) => x.items.filter((i) => i.taxOnly).map((i) => i.amount)))
  const exempt = ofLine(g, 'exemptAguinaldo')
  const taxedAguinaldo = subMoney(ofKeys(g, 'AGUINALDO', 'AGUIPROP'), exempt)
  const subject = ofLine(g, 'taxBase')
  // "Monto devengado" includes ISSS and AFP and leaves out bonuses and aguinaldo.
  const earned = subMoney(subMoney(addMoney(subject, isss, afp), bonus), taxedAguinaldo)
  return { earned, bonus, withheld: ofKeys(g, 'RENTA'), exempt, taxedAguinaldo, isss, afp, subject }
}

// Income codes of the legacy program: 01 permanent, 60 without tax withheld,
// 11 services, 33 services of a non-resident.
const incomeCode = (e: EmployeeRow, withheld: string): string =>
  e.isEventual ? (e.isForeign ? '33' : '11') : withheld === '0.00' ? '60' : '01'

const taxId = (e: EmployeeRow) => e.nit ?? digitsOnly(e.docNumber)
const surnameFirst = (e: EmployeeRow) =>
  cleanName([e.firstSurname, e.secondSurname, e.firstName, e.secondName].filter(Boolean).join(' ')).slice(0, 40)

// Informe anual de retenciones: 51 columns (A–AY), amounts in cents, no header.
export function f910(ctx: Ctx, year: number): FileDraft {
  const warnings = ['Compare un registro con la plantilla vigente de Hacienda antes de presentarlo: la estructura es la del manual de 2019.']
  const lines = paidLines(ctx, `${year}-01`, `${year}-12`)
  const withheld: string[] = []
  const rows = byEmployee(lines).map((g) => {
    const e = g[0]!.employee
    const a = amounts(g)
    withheld.push(a.withheld)
    const id = taxId(e)
    if (!id) warnings.push(`${e.code}: falta el NIT o DUI.`)
    const months = Array.from({ length: 12 }, (_, m) => {
      const x = amounts(g.filter((p) => Number(p.period.slice(5)) === m + 1))
      return [x.subject, x.withheld, x.afp].map(cents)
    }).flat()
    const none = '0'
    return [
      surnameFirst(e), id.padStart(14, '0'), incomeCode(e, a.withheld), cents(a.earned), cents(a.bonus), cents(a.withheld),
      cents(a.exempt), cents(a.taxedAguinaldo), cents(a.isss), cents(a.afp), none, none, none, none, ...months, String(year),
    ]
  })
  const paid = new Set(lines.map((x) => x.period)).size
  if (paid < 12) warnings.push(`Solo hay planillas cerradas en ${paid} de 12 meses.`)
  return { fileName: `F910_${year}.csv`, layout: 'F910-2019', rows, separator: ';', total: total(withheld), warnings }
}

// Detail of the income tax withheld in a month, to fill the F14. With header: the
// official annex layout is still to be confirmed (docs/sistema/planilla.md §6).
export function rentaMensual(ctx: Ctx, period: string): FileDraft {
  const warnings = ['Es un detalle de apoyo para el F14, no el anexo oficial.']
  const withheld: string[] = []
  const rows = byEmployee(paidLines(ctx, period, period)).map((g) => {
    const e = g[0]!.employee
    const a = amounts(g)
    withheld.push(a.withheld)
    if (!taxId(e)) warnings.push(`${e.code}: falta el NIT o DUI.`)
    return [
      e.isForeign ? '2' : '1', cleanName(fullName(e)), e.nit ?? '', digitsOnly(e.docNumber), incomeCode(e, a.withheld),
      a.earned, a.bonus, a.withheld, a.exempt, a.taxedAguinaldo, a.afp, a.isss, `${period.slice(5)}${period.slice(0, 4)}`,
    ]
  })
  const header = [
    'Domiciliado', 'Nombre', 'NIT', 'DUI', 'Código de ingreso', 'Monto devengado', 'Bonificaciones', 'Impuesto retenido',
    'Aguinaldo exento', 'Aguinaldo gravado', 'AFP', 'ISSS', 'Período',
  ]
  return { fileName: `RENTA_${period.replace('-', '')}.csv`, layout: 'detalle-1', rows: [header, ...rows], separator: ';', total: total(withheld), warnings }
}
