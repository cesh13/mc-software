'use client'

import type { CONTINGENCY_TYPES, DteAttempt, DteEnvironment, DteRow, DteType } from '@accounting/shared'
import { formatDate } from '@/lib/format'
import { DTE } from '@/components/ventas/use-sales'

export { DTE }
export type DteDetail = DteRow & { attemptLog: DteAttempt[]; json: Record<string, unknown>; signed: string | null }
export type Gap = { series: string; environment: DteEnvironment; first: number; last: number; missing: number[]; unused: string[] }
type Stored = { user: boolean; password: boolean; certificate: boolean; certificatePassword: boolean }
export type DteSetup = { environment: DteEnvironment; credentials: Record<'pruebas' | 'produccion', Stored>; missingProfile: string[]; hasResponsible: boolean }
export type ControlNumber = { type: DteType | null; defined: boolean; last: number }
export type Contingency = {
  id: string; establishmentId: string; type: keyof typeof CONTINGENCY_TYPES; reason: string; startedAt: string; endedAt: string | null
  state: 'abierta' | 'por_reportar' | 'reportada' | 'rechazada' | 'sin_documentos'; message: string | null; documents: number
}
export const CONTINGENCY_STATES: Record<Contingency['state'], string> = {
  abierta: 'Abierta', por_reportar: 'Por informar a Hacienda', reportada: 'Informada a Hacienda', rechazada: 'Rechazada por Hacienda', sin_documentos: 'Cerrada sin documentos',
}
export const ENVIRONMENT_LABELS: Record<DteEnvironment, string> = { simulado: 'Simulado (no sale de esta computadora)', pruebas: 'Pruebas de Hacienda', produccion: 'Producción' }

// Times are stored in UTC and read in El Salvador, whatever the computer says.
export const localTime = (iso: string): string => {
  const d = new Date(Date.parse(iso) - 6 * 3600_000).toISOString()
  return `${formatDate(d.slice(0, 10))} ${d.slice(11, 16)}`
}
