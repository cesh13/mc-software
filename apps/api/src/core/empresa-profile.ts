import { eq } from 'drizzle-orm'
import type { EmpresaProfile } from '@accounting/shared'
import type { Db, EmpresaProfileReader, ServiceContext } from '@accounting/shared/server'
import { coreEmpresaProfile } from '../db/schema.js'

const EMPTY = {
  legalName: '', tradeName: '', nit: '', nrc: '', giro: '', economicActivityCode: '', departmentCode: '',
  municipalityCode: '', districtCode: '', address: '', phone: '', email: '', logoRef: null, amountsLegend: '',
}

export function readProfile(db: Db, empresaId: string): EmpresaProfile {
  const row = db.select().from(coreEmpresaProfile).where(eq(coreEmpresaProfile.empresaId, empresaId)).get()
  return row ?? { ...EMPTY, empresaId, updatedBy: null, updatedAt: null }
}

// Contract `empresaProfile`: the fiscal card, read only.
export const empresaProfileService = (ctx: ServiceContext): EmpresaProfileReader => ({
  get: () => readProfile(ctx.db, ctx.empresaId),
})
