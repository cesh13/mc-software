import { Decimal } from 'decimal.js'
import { eq } from 'drizzle-orm'
import { lastDayOfPeriod, subMoney } from '@accounting/shared'
import { coreEmpresaProfileRef as profile } from '../../refs.js'
import { settingsOf, type Ctx } from '../../lib/context.js'
import { listAbsences } from '../absences.js'
import type { EmployeeRow } from '../employees.js'
import { byEmployee, ofKeys, ofLine, paidLines, total, type PaidLine } from '../history.js'
import { cleanName, digitsOnly, type FileDraft } from './csv.js'

const HOURS = '8'

function codesOf(emp: EmployeeRow, period: string, has: { vacation: boolean; extra: boolean }, absences: Set<string>): string[] {
  const codes: string[] = []
  // The amount columns are only accepted with their code, so it goes first.
  if (has.vacation) codes.push(has.extra ? '10' : '09')
  else if (has.extra) codes.push('02')
  if (emp.terminationDate?.startsWith(period)) codes.push('07')
  if (emp.hireDate.startsWith(period)) codes.push('08')
  if (absences.has('incapacidad')) codes.push('06')
  if (absences.has('permiso_sin_pago')) codes.push('05')
  return codes
}

const vacationDays = (rows: PaidLine[]) =>
  rows.flatMap((x) => x.items).filter((x) => x.key === 'VACACION').reduce((n, x) => n + Number(x.quantity ?? 0), 0)

// Planilla Única (SPU) for ISSS and AFP: 21 columns, no header. Structure published
// by the Superintendencia del Sistema Financiero (docs/sistema/planilla.md §6).
export function planillaUnica(ctx: Ctx, period: string): FileDraft {
  const settings = settingsOf(ctx)
  const nit = digitsOnly(ctx.db.select().from(profile).where(eq(profile.empresaId, ctx.empresaId)).get()?.nit)
  const employer = settings.get<string>('payroll', 'employerIsss')
  const center = settings.get<string>('payroll', 'workCenter')
  const warnings: string[] = []
  if (nit.length !== 14 && nit.length !== 9) warnings.push('La ficha de la empresa no tiene un NIT válido.')
  if (!employer) warnings.push('Falta el número patronal del ISSS (Planilla › Cuentas contables).')
  const maxDays = Number(lastDayOfPeriod(period).slice(8))
  const lines = paidLines(ctx, period, period).filter((x) => x.type !== 'aguinaldo' && !x.line.isEventual)
  const rows = byEmployee(lines).map((g) => {
    const e = g[0]!.employee
    const salary = subMoney(ofKeys(g, 'SUELDO', 'INCAP'), ofKeys(g, 'TARDANZA'))
    const vacation = ofKeys(g, 'VACACION', 'PRIMAVAC', 'VACPROP')
    const rest = new Decimal(ofLine(g, 'pensionBase')).minus(salary).minus(vacation)
    const extra = rest.gt(0) ? rest.toFixed(2) : '0.00'
    const days = Math.min(maxDays, g.reduce((n, x) => n + Number(x.line.daysWorked), 0))
    const absences = new Set(listAbsences(ctx, { employeeId: e.id, from: `${period}-01`, to: lastDayOfPeriod(period) }).map((a) => a.kind as string))
    const codes = codesOf(e, period, { vacation: vacation !== '0.00', extra: extra !== '0.00' }, absences)
    const doc = digitsOnly(e.docNumber) || cleanName(e.docNumber)
    if (!doc) warnings.push(`${e.code}: falta el número de documento.`)
    if (!e.isssNumber) warnings.push(`${e.code}: falta el número de ISSS.`)
    if (e.pension === 'NINGUNA') warnings.push(`${e.code}: no tiene AFP; revise el código de observación.`)
    if (salary === '0.00' || days === 0) warnings.push(`${e.code}: sin salario o sin días trabajados en el mes; el portal pide valores mayores que cero.`)
    if (codes.length > 2) warnings.push(`${e.code}: tiene más de dos observaciones (${codes.join(', ')}); solo caben dos.`)
    return [
      nit, employer, `${period.slice(5)}${period.slice(0, 4)}`, center, doc, e.docType, e.isssNumber ?? '',
      e.pension === 'NINGUNA' ? '' : e.pension, cleanName(e.firstName), cleanName(e.secondName), cleanName(e.firstSurname),
      cleanName(e.secondSurname), cleanName(e.marriedSurname), salary, extra, vacation, String(days), HOURS,
      String(vacationDays(g)), codes[0] ?? '00', codes[1] ?? '00',
    ]
  })
  return {
    fileName: `SPU_${period.slice(5)}${period.slice(0, 4)}.csv`, layout: 'SPU-2023', rows, separator: ',', warnings,
    total: total(rows.flatMap((r) => [r[13]!, r[14]!, r[15]!])),
  }
}
