import { Hono } from 'hono'
import { absenceInput, employeeInput, priorIncomeInput, recurringInput, salaryInput, vacationInput } from '@accounting/shared'
import { requirePermission, type ModuleEnv } from '@accounting/shared/server'
import { ctxOf } from '../lib/context.js'
import { createAbsence, createVacation, listAbsences, listVacations, voidAbsence, voidVacation } from '../services/absences.js'
import { createEmployee, getEmployee, listEmployees, setEmployeeActive, updateEmployee } from '../services/employees.js'
import { listRecurring, saveRecurring, setRecurringActive } from '../services/recurring.js'
import { addSalary, listPriorIncome, listSalaries, savePriorIncome, voidSalary } from '../services/salaries.js'
import { readJson } from './body.js'
import { SALARIES } from './config.js'

const VIEW = requirePermission('pay.employee.view')
const MANAGE = requirePermission('pay.employee.manage')
const DEACTIVATE = requirePermission('pay.employee.deactivate')
const SALARY = requirePermission('pay.salary.manage')

export const employeesRouter = new Hono<ModuleEnv>()
employeesRouter.get('/', VIEW, (c) => c.json(listEmployees(ctxOf(c), c.req.query('inactive') === '1')))
employeesRouter.get('/:id', VIEW, (c) => c.json(getEmployee(ctxOf(c), c.req.param('id'))))
employeesRouter.post('/', MANAGE, async (c) => c.json(createEmployee(ctxOf(c), employeeInput.parse(await readJson(c))), 201))
employeesRouter.put('/:id', MANAGE, async (c) =>
  c.json(updateEmployee(ctxOf(c), c.req.param('id'), employeeInput.parse(await readJson(c)))))
employeesRouter.post('/:id/deactivate', DEACTIVATE, (c) => c.json(setEmployeeActive(ctxOf(c), c.req.param('id'), false)))
employeesRouter.post('/:id/reactivate', DEACTIVATE, (c) => c.json(setEmployeeActive(ctxOf(c), c.req.param('id'), true)))

employeesRouter.get('/:id/salaries', VIEW, SALARIES, (c) => c.json(listSalaries(ctxOf(c), c.req.param('id'))))
employeesRouter.post('/:id/salaries', SALARY, SALARIES, async (c) =>
  c.json(addSalary(ctxOf(c), c.req.param('id'), salaryInput.parse(await readJson(c))), 201))
employeesRouter.post('/:id/salaries/:salaryId/void', SALARY, SALARIES, (c) =>
  c.json(voidSalary(ctxOf(c), c.req.param('id'), c.req.param('salaryId'))))
employeesRouter.get('/:id/prior-income', VIEW, SALARIES, (c) => c.json(listPriorIncome(ctxOf(c), c.req.param('id'))))
employeesRouter.put('/:id/prior-income', SALARY, SALARIES, async (c) =>
  c.json(savePriorIncome(ctxOf(c), c.req.param('id'), priorIncomeInput.parse(await readJson(c)))))

export const absencesRouter = new Hono<ModuleEnv>()
absencesRouter.get('/', VIEW, (c) => c.json(listAbsences(ctxOf(c), {
  employeeId: c.req.query('employeeId') || undefined, from: c.req.query('from') || undefined, to: c.req.query('to') || undefined,
  inactive: c.req.query('inactive') === '1',
})))
absencesRouter.post('/', MANAGE, async (c) => c.json({ id: createAbsence(ctxOf(c), absenceInput.parse(await readJson(c))) }, 201))
absencesRouter.post('/:id/void', MANAGE, (c) => {
  voidAbsence(ctxOf(c), c.req.param('id'))
  return c.json({ ok: true })
})

export const vacationsRouter = new Hono<ModuleEnv>()
vacationsRouter.get('/', VIEW, (c) => c.json(listVacations(ctxOf(c), {
  employeeId: c.req.query('employeeId') || undefined, inactive: c.req.query('inactive') === '1',
})))
vacationsRouter.post('/', MANAGE, async (c) => c.json({ id: createVacation(ctxOf(c), vacationInput.parse(await readJson(c))) }, 201))
vacationsRouter.post('/:id/void', MANAGE, (c) => {
  voidVacation(ctxOf(c), c.req.param('id'))
  return c.json({ ok: true })
})

const REC_MANAGE = requirePermission('pay.recurring.manage')
export const recurringRouter = new Hono<ModuleEnv>()
recurringRouter.get('/', requirePermission('pay.recurring.view'), (c) => c.json(listRecurring(ctxOf(c), {
  employeeId: c.req.query('employeeId') || undefined, inactive: c.req.query('inactive') === '1',
})))
recurringRouter.post('/', REC_MANAGE, async (c) => c.json(saveRecurring(ctxOf(c), recurringInput.parse(await readJson(c))), 201))
// Changing one means seeing its amount.
recurringRouter.put('/:id', REC_MANAGE, SALARIES, async (c) =>
  c.json(saveRecurring(ctxOf(c), recurringInput.parse(await readJson(c)), c.req.param('id'))))
recurringRouter.post('/:id/deactivate', REC_MANAGE, (c) => c.json(setRecurringActive(ctxOf(c), c.req.param('id'), false)))
recurringRouter.post('/:id/reactivate', REC_MANAGE, (c) => c.json(setRecurringActive(ctxOf(c), c.req.param('id'), true)))
