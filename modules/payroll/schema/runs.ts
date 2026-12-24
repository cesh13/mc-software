import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { CONCEPT_KINDS, PENSION_SCHEMES, RUN_STATUSES, RUN_TYPES } from '@accounting/shared'
import { coreEmpresasRef, glCostCentersRef } from '../refs.js'
import { payConcepts } from './config.js'
import { payDepartments, payEmployees } from './employees.js'

const empresa = () => text('empresa_id').notNull().references(() => coreEmpresasRef.id)
const money = (name: string) => text(name).notNull().default('0.00')

// Planilla (fortnight or month), aguinaldo of a year, or the liquidation of one
// employee. Closed runs never change; a mistake is reopened with a reason.
export const payRuns = sqliteTable('pay_runs', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  type: text('type', { enum: RUN_TYPES }).notNull(),
  label: text('label').notNull(),
  period: text('period').notNull(), // AAAA-MM where taxes and contributions count
  fortnight: integer('fortnight'),  // 1, 2, 0 = whole month; null for the other types
  dateFrom: text('date_from').notNull(),
  dateTo: text('date_to').notNull(),
  payDate: text('pay_date').notNull(),
  status: text('status', { enum: RUN_STATUSES }).notNull(),
  meta: text('meta'),               // JSON: data of the liquidation
  params: text('params'),           // JSON: legal values used in the last calculation
  hasUnconfirmedParams: integer('has_unconfirmed_params', { mode: 'boolean' }).notNull().default(false),
  gross: money('gross'),
  deductions: money('deductions'),
  net: money('net'),
  employerCost: money('employer_cost'),
  isPosted: integer('is_posted', { mode: 'boolean' }).notNull().default(false),
  calculatedBy: text('calculated_by'),
  calculatedAt: text('calculated_at'),
  closedBy: text('closed_by'),
  closedAt: text('closed_at'),
  voidReason: text('void_reason'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [index('pay_runs_empresa_period_idx').on(t.empresaId, t.period)])

// One employee in one run, rebuilt by every calculation until the run closes.
export const payRunLines = sqliteTable('pay_run_lines', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  runId: text('run_id').notNull().references(() => payRuns.id),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  departmentId: text('department_id').references(() => payDepartments.id),
  costCenterId: text('cost_center_id').references(() => glCostCentersRef.id),
  pension: text('pension', { enum: PENSION_SCHEMES }).notNull(),
  isEventual: integer('is_eventual', { mode: 'boolean' }).notNull(),
  daysWorked: text('days_worked').notNull(),
  salary: money('salary'),
  isssBase: money('isss_base'),
  pensionBase: money('pension_base'),
  taxBase: money('tax_base'),
  exemptAguinaldo: money('exempt_aguinaldo'),
  gross: money('gross'),
  deductions: money('deductions'),
  net: money('net'),
  employerCost: money('employer_cost'),
  warnings: text('warnings').notNull().default('[]'),
}, (t) => [
  uniqueIndex('pay_run_lines_run_employee_uq').on(t.runId, t.employeeId),
  index('pay_run_lines_employee_idx').on(t.employeeId),
])

// One concept of one line (replaces the ~130 fixed columns of PLANILLA).
export const payRunItems = sqliteTable('pay_run_items', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  lineId: text('line_id').notNull().references(() => payRunLines.id),
  conceptId: text('concept_id').notNull().references(() => payConcepts.id),
  kind: text('kind', { enum: CONCEPT_KINDS }).notNull(),
  quantity: text('quantity'),
  amount: text('amount').notNull(),
  // Plain text: a real foreign key would make employees.ts and runs.ts depend on each other twice.
  recurringId: text('recurring_id'),
  note: text('note'),
  sort: integer('sort').notNull(),
}, (t) => [index('pay_run_items_line_idx').on(t.lineId), index('pay_run_items_recurring_idx').on(t.recurringId)])

// What the user types for an employee in a run; the calculation reads it.
export const payNovelties = sqliteTable('pay_novelties', {
  id: text('id').primaryKey(),
  empresaId: empresa(),
  runId: text('run_id').notNull().references(() => payRuns.id),
  employeeId: text('employee_id').notNull().references(() => payEmployees.id),
  kind: text('kind', { enum: ['concepto', 'hora_extra', 'horas'] }).notNull(),
  conceptId: text('concept_id').references(() => payConcepts.id),
  overtimeCode: text('overtime_code'),
  quantity: text('quantity'),
  amount: text('amount'),
  note: text('note'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (t) => [index('pay_novelties_run_idx').on(t.runId)])
