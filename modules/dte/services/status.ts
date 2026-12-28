import type { DteStatus } from '@accounting/shared'
import type { Ctx } from '../lib/context.js'
import type { DteDoc } from './issue.js'

export function statusOf(_ctx: Ctx, r: DteDoc): DteStatus {
  const ambiente = r.environment === 'produccion' ? '01' : '00'
  return {
    dteDocumentId: r.id, controlNo: r.controlNo, generationCode: r.generationCode, type: r.type, environment: r.environment, state: r.state,
    seal: r.seal, rejection: r.rejectMessage ? { code: r.rejectCode, message: r.rejectMessage } : null,
    correctBy: r.state === 'rechazado' ? new Date(Date.parse(r.updatedAt) + 24 * 3600_000).toISOString() : null,
    issuedAt: `${r.issueDate}T${r.issueTime}`, acceptedAt: r.acceptedAt, attempts: r.attempts, nextAttemptAt: r.nextAttemptAt,
    qrUrl: `https://admin.factura.gob.sv/consultaPublica?ambiente=${ambiente}&codGen=${r.generationCode}&fechaEmi=${r.issueDate}`,
    // The simulator and the test environment never produce a valid tax document.
    isDeliverable: r.environment === 'produccion' && ['aceptado', 'contingencia', 'invalidacion_pendiente'].includes(r.state),
  }
}
