import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { ABSENCE_KINDS, DOC_TYPES, PAY_FREQUENCIES, PAY_TYPES, PENSION_SCHEMES, RECURRING_SCHEDULES } from '@accounting/shared'
import { coreEmpresasRef, glCostCentersRef } from '../refs.js'
import { payConcepts } from './config.js'
import { payRuns } from './runs.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const flag = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false)
const active = () => integer('is_active', { mode: 'boolean' }).notNull().default(true)
const stamps = () => ({ createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull() })

// Legacy DIVISION.
export const payDepartments = sqliteTable('pay_departments', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  costCenterId: text('cost_center_id').references(() => glCostCentersRef.id),
  isActive: active(),
  ...stamps(),
}, (t) => [uniqueIndex('pay_departments_empresa_code_uq').on(t.empresaId, t.code)])

// Legacy CARGOS.
export const payPositions = sqliteTable('pay_positions', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  isActive: active(),
  ...stamps(),
}, (t) => [uniqueIndex('pay_positions_empresa_code_uq').on(t.empresaId, t.code)])

// Legacy MAESTRO, without salary (pay_salaries), health data or accounts.
export const payEmployees = sqliteTable('pay_employees', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  code: text('code').notNull(),
  firstName: text('first_name').notNull(),
  secondName: text('second_name'),
  firstSurname: text('first_surname').notNull(),
  secondSurname: text('second_surname'),
  marriedSurname: text('married_surname'),
  docType: text('doc_type', { enum: DOC_TYPES }).notNull(),
  docNumber: text('doc_number'),
  nit: text('nit'),
  isssNumber: text('isss_number'),
  nup: text('nup'),
  birthDate: text('birth_date'),
  sex: text('sex', { enum: ['F', 'M'] }),
  phone: text('phone'),
  email: text('email'),
  address: text('address'),
  hireDate: text('hire_date').notNull(),
  terminationDate: text('termination_date'),
  departmentId: text('department_id').references(() => payDepartments.id),
  positionId: text('position_id').references(() => payPositions.id),
  payType: text('pay_type', { enum: PAY_TYPES }).notNull(),
  frequency: text('frequency', { enum: PAY_FREQUENCIES }).notNull(),
  pension: text('pension', { enum: PENSION_SCHEMES }).notNull(),
  isEventual: flag('is_eventual'),
  isForeign: flag('is_foreign'),
  skipIsss: flag('skip_isss'),
  skipRecalc: flag('skip_recalc'),
  noAguinaldo: flag('no_aguinaldo'),
  hasAlimony: flag('has_alimony'),
  bankName: text('bank_name'),
  bankAccount: text('bank_account'),
  isActive: active(),
  ...stamps(),
}, (t) => [uniqueIndex('pay_employees_empresa_code_uq').on(t.empresaId, t.code)])

// Salary history: the one in force at the end of the period is used. Never edited.
export const paySalaries = sqliteTable('pay_salaries', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  effectiveFrom: text('effective_from').notNull(),
  amount: text('amount').notNull(), // per month, or per hour when pay_type = 'hora'
  reason: text('reason').notNull(),
  isActive: active(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, (t) => [index('pay_salaries_employee_idx').on(t.employeeId, t.effectiveFrom)])

// Income and tax of the year from another employer, or from before this system (RECORI).
export const payPriorIncome = sqliteTable('pay_prior_income', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  year: integer('year').notNull(),
  taxable: text('taxable').notNull(),
  withheld: text('withheld').notNull(),
  note: text('note'),
  ...stamps(),
}, (t) => [uniqueIndex('pay_prior_income_employee_year_uq').on(t.employeeId, t.year)])

// Discounts, loans and incomes that repeat (DESCUENT, INGRESOS, PRESTAMO). What was
// applied and the balance come from the items of closed runs.
export const payRecurring = sqliteTable('pay_recurring', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  conceptId: text('concept_id').notNull().references(() => payConcepts.id),
  amount: text('amount').notNull(),
  schedule: text('schedule', { enum: RECURRING_SCHEDULES }).notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  total: text('total'),
  reference: text('reference'),
  isActive: active(),
  ...stamps(),
}, (t) => [index('pay_recurring_employee_idx').on(t.employeeId)])

// Legacy AUSENCIA.
export const payAbsences = sqliteTable('pay_absences', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  kind: text('kind', { enum: ABSENCE_KINDS }).notNull(),
  dateFrom: text('date_from').notNull(),
  dateTo: text('date_to').notNull(),
  minutes: integer('minutes').notNull().default(0),
  note: text('note'),
  isActive: active(),
  ...stamps(),
}, (t) => [index('pay_absences_employee_idx').on(t.employeeId, t.dateFrom)])

// Legacy VACACION: scheduled days; run_id = the closed run that paid the premium.
export const payVacations = sqliteTable('pay_vacations', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  serviceFrom: text('service_from').notNull(),
  serviceTo: text('service_to').notNull(),
  startDate: text('start_date').notNull(),
  days: integer('days').notNull(),
  runId: text('run_id').references(() => payRuns.id),
  isActive: active(),
  ...stamps(),
}, (t) => [index('pay_vacations_employee_idx').on(t.employeeId, t.startDate)])
