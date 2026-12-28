import { payConceptAccounts, payConcepts, payExportFiles, payParamSets } from './schema/config.js'
import {
  payAbsences, payDepartments, payEmployees, payPositions, payPriorIncome, payRecurring, paySalaries, payVacations,
} from './schema/employees.js'
import { payNovelties, payRunItems, payRunLines, payRuns } from './schema/runs.js'

export * from './schema/config.js'
export * from './schema/employees.js'
export * from './schema/runs.js'

export default {
  payParamSets, payConcepts, payConceptAccounts, payExportFiles, payDepartments, payPositions, payEmployees,
  paySalaries, payPriorIncome, payRecurring, payAbsences, payVacations, payRuns, payRunLines, payRunItems, payNovelties,
}
