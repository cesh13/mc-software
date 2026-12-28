import type { PayDepartment, PayPosition } from '@accounting/shared'
import { payDepartments, payPositions } from '../schema.js'
import { assertCostCenter, catalog } from './common.js'

export const departments = catalog<PayDepartment>({
  table: payDepartments as never, entity: 'departamento', noun: 'un departamento', label: 'El departamento',
  validate: (ctx, input) => assertCostCenter(ctx, input.costCenterId as string | null | undefined),
})

export const positions = catalog<PayPosition>({
  table: payPositions as never, entity: 'puesto', noun: 'un puesto', label: 'El puesto',
})
