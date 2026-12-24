// Response types of the payroll module. Amounts are null without core.salaries.view.
import type { z } from 'zod'
import type { Money } from './money.js'
import type {
  AbsenceKind, ConceptKind, PensionScheme, RecurringSchedule, RunStatus, RunType, SeveranceMeta, employeeInput,
} from './payroll.js'

// The permission that shows salaries and every amount derived from them.
export const SALARY_PERMISSION = 'core.salaries.view'

export type PayDepartment = { id: string; code: string; name: string; costCenterId: string | null; isActive: boolean }
export type PayPosition = { id: string; code: string; name: string; isActive: boolean }

export type Employee = z.output<typeof employeeInput> & {
  id: string; name: string; departmentName: string | null; positionName: string | null
  terminationDate: string | null; isActive: boolean
  salary: Money | null
}
export type SalaryRow = { id: string; effectiveFrom: string; amount: Money; reason: string; createdBy: string; createdAt: string }
export type PriorIncome = { id: string; year: number; taxable: Money; withheld: Money; note: string | null }

export type PayConcept = {
  id: string; code: string; name: string; kind: ConceptKind; systemKey: string | null
  affectsIsss: boolean; affectsPension: boolean; affectsTax: boolean; isActive: boolean
}
export type ConceptAccount = { conceptId: string; costCenterId: string | null; debitAccountId: string | null; creditAccountId: string | null }

export type Recurring = {
  id: string; employeeId: string; employeeCode: string; employeeName: string
  conceptId: string; conceptName: string; kind: ConceptKind
  amount: Money | null; schedule: RecurringSchedule; startDate: string; endDate: string | null
  total: Money | null; applied: Money | null; balance: Money | null; reference: string | null; isActive: boolean
}
export type Absence = {
  id: string; employeeId: string; employeeCode: string; employeeName: string
  kind: AbsenceKind; dateFrom: string; dateTo: string; minutes: number; note: string | null; isActive: boolean
}
export type Vacation = {
  id: string; employeeId: string; employeeCode: string; employeeName: string
  serviceFrom: string; serviceTo: string; startDate: string; days: number; isPaid: boolean; isActive: boolean
}

export type RunSummary = {
  id: string; type: RunType; label: string; period: string; fortnight: number | null
  dateFrom: string; dateTo: string; payDate: string; status: RunStatus; employees: number
  gross: Money | null; deductions: Money | null; net: Money | null; employerCost: Money | null
  isPosted: boolean; hasUnconfirmedParams: boolean
}
export type RunItem = {
  id: string; conceptId: string; code: string; name: string; kind: ConceptKind
  quantity: string | null; amount: Money | null; note: string | null
}
export type RunLine = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; departmentName: string | null
  positionName: string | null; daysWorked: string; salary: Money | null
  gross: Money | null; deductions: Money | null; net: Money | null; employerCost: Money | null
  isssBase: Money | null; pensionBase: Money | null; taxBase: Money | null
  warnings: string[]; items: RunItem[]
}
export type Novelty = {
  id: string; employeeId: string; kind: 'concepto' | 'hora_extra' | 'horas'; conceptId: string | null
  overtimeCode: string | null; quantity: string | null; amount: Money | null; note: string | null
}
export type RunDetail = RunSummary & {
  severance: SeveranceMeta | null; voidReason: string | null; lines: RunLine[]; novelties: Novelty[]
  entry: { number: string; period: string } | null
}
export type PayrollEntryPreview = {
  date: string; concept: string
  lines: { accountCode: string; accountName: string; costCenterCode: string | null; debit: Money; credit: Money }[]
  totals: { debit: Money; credit: Money }
}

export type LegalSummaryRow = {
  employeeId: string; code: string; name: string; pension: PensionScheme
  gross: Money; taxBase: Money; isss: Money; afp: Money; renta: Money
  isssEmployer: Money; afpEmployer: Money; incaf: Money; net: Money
}
export type LegalSummary = { from: string; to: string; rows: LegalSummaryRow[]; totals: Omit<LegalSummaryRow, 'employeeId' | 'code' | 'name' | 'pension'> }

export const PAY_EXPORTS = ['planilla_unica', 'renta_mensual', 'f910', 'banco'] as const
export type PayExportKind = (typeof PAY_EXPORTS)[number]
export type PayExportFile = { fileName: string; content: string; rows: number; total: Money; warnings: string[] }
