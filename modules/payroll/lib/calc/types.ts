import type { ConceptKind, ParamValues } from '@accounting/shared'

// Concepts the calculation writes by itself.
export type SystemKey =
  | 'SUELDO' | 'HEXTRA' | 'VACACION' | 'PRIMAVAC' | 'INCAP' | 'AGUINALDO' | 'INDEM' | 'VACPROP' | 'AGUIPROP'
  | 'ISSS' | 'AFP' | 'RENTA' | 'TARDANZA' | 'PROCU' | 'ISSSP' | 'AFPP' | 'INCAF'

export type Concept = {
  id: string; code: string; name: string; kind: ConceptKind; systemKey: string | null
  affectsIsss: boolean; affectsPension: boolean; affectsTax: boolean; sort: number
}
export type ConceptMap = { byKey: (key: SystemKey) => Concept; byId: (id: string) => Concept }

export type EmployeeCalc = {
  id: string; hireDate: string; terminationDate: string | null; payType: 'mensual' | 'hora'
  pension: 'COF' | 'MAX' | 'NINGUNA'; isEventual: boolean; isForeign: boolean
  skipIsss: boolean; skipRecalc: boolean; hasAlimony: boolean
  salary: string // per month or per hour, see payType
}

// Already closed in the same month (ceilings) and in the same year (tax adjustment).
export type Prior = {
  month: { isssBase: string; isss: string; isssp: string; incaf: string; pensionBase: string; afp: string; afpp: string; taxBase: string; renta: string }
  year: { taxBase: string; renta: string; exemptAguinaldo: string; months: number }
}

export type NoveltyCalc = {
  kind: 'concepto' | 'hora_extra' | 'horas'; conceptId: string | null; overtimeCode: string | null
  quantity: string | null; amount: string | null; note: string | null
}
export type RecurringCalc = { id: string; conceptId: string; amount: string; reference: string | null }

export type CalcInput = {
  employee: EmployeeCalc
  params: ParamValues
  concepts: ConceptMap
  prior: Prior
  novelties: NoveltyCalc[]
  recurring: RecurringCalc[]
  // Employees of the empresa, for the INCAF threshold.
  headcount: number
}

export type CalcItem = {
  conceptId: string; kind: ConceptKind; quantity: string | null; amount: string
  recurringId: string | null; note: string | null; sort: number
}
export type CalcLine = {
  daysWorked: string; salary: string; isssBase: string; pensionBase: string; taxBase: string; exemptAguinaldo: string
  gross: string; deductions: string; net: string; employerCost: string
  warnings: string[]; items: CalcItem[]
}
