import { RuleError } from '@accounting/shared/server'
import type { DteEnvironment, DteType } from '@accounting/shared'
import { secretsOf, sha256, type Ctx } from '../lib/context.js'

// What Hacienda answered. 'unknown': no answer, so it may or may not have it.
export type MhAnswer =
  | { kind: 'accepted'; seal: string; raw: unknown }
  | { kind: 'rejected'; code: string | null; message: string; raw: unknown }
  | { kind: 'missing'; raw: unknown }
  | { kind: 'unknown'; message: string }

export type Outgoing = { type: DteType; version: number; generationCode: string; signed: string }
export interface MhClient {
  // Whether documents are signed with the empresa's certificate.
  signs: boolean
  send(doc: Outgoing): Promise<MhAnswer>
  query(q: { nit: string; type: DteType; generationCode: string }): Promise<MhAnswer>
  invalidate(event: { version: number; signed: string }): Promise<MhAnswer>
  contingency(event: { nit: string; signed: string }): Promise<MhAnswer>
}

// Simulated Hacienda: nothing leaves this computer. Its seals start with SIMULADO
// so nobody takes them for real ones.
const simulated: MhClient = {
  signs: false,
  send: async (d) => ({ kind: 'accepted', seal: simulatedSeal(d.generationCode), raw: { simulado: true } }),
  query: async (q) => ({ kind: 'accepted', seal: simulatedSeal(q.generationCode), raw: { simulado: true } }),
  invalidate: async (e) => ({ kind: 'accepted', seal: simulatedSeal(e.signed), raw: { simulado: true } }),
  contingency: async (e) => ({ kind: 'accepted', seal: simulatedSeal(e.signed), raw: { simulado: true } }),
}
const simulatedSeal = (seed: string) => `SIMULADO${sha256(seed).slice(0, 32).toUpperCase()}`

const BASE: Record<'pruebas' | 'produccion', string> = {
  pruebas: 'https://apitest.dtes.mh.gob.sv',
  produccion: 'https://api.dtes.mh.gob.sv',
}
const TIMEOUT_MS = 8000
const TOKEN_MS = 23 * 3600_000

type Fetch = typeof fetch
let http: Fetch = (...args) => fetch(...args)
// Tests replace the network with a local double.
export function useFetch(f: Fetch): void {
  http = f
  tokens.clear()
}

// Tokens live in memory only, one per empresa and environment.
const tokens = new Map<string, { value: string; until: number }>()
type Body = Record<string, unknown>
type Reply = { status: number; body: Body }

async function call(url: string, init: RequestInit): Promise<Reply> {
  const res = await http(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  const text = await res.text()
  let body: Body = {}
  try {
    body = text ? (JSON.parse(text) as Body) : {}
  } catch {
    body = { texto: text.slice(0, 500) }
  }
  return { status: res.status, body }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

function answerOf({ status, body }: Reply): MhAnswer {
  const seal = str(body.selloRecibido)
  if (['PROCESADO', 'RECIBIDO'].includes(String(body.estado)) && seal) return { kind: 'accepted', seal, raw: body }
  if (body.estado === 'RECHAZADO') {
    const notes = Array.isArray(body.observaciones) ? body.observaciones.filter((o) => typeof o === 'string') : []
    const message = [...new Set([str(body.descripcionMsg) ?? str(body.mensaje), ...notes].filter(Boolean))].join('. ')
    return { kind: 'rejected', code: str(body.codigoMsg), message: message || 'Hacienda rechazó el documento sin indicar el motivo.', raw: body }
  }
  if (status === 404) return { kind: 'missing', raw: body }
  return { kind: 'unknown', message: `Hacienda respondió ${status} sin un resultado.` }
}

function httpClient(ctx: Ctx, env: 'pruebas' | 'produccion'): MhClient {
  const tokenKey = `${ctx.empresaId}:${env}`
  async function token(): Promise<string> {
    const known = tokens.get(tokenKey)
    if (known && known.until > Date.now()) return known.value
    const secrets = secretsOf(ctx)
    const user = secrets.get(`dte.${env}.user`)
    const pwd = secrets.get(`dte.${env}.password`)
    if (!user || !pwd) throw new RuleError('Faltan las credenciales de Hacienda (Factura electrónica › Configuración).', 409, 'credentials_missing')
    const { body } = await call(`${BASE[env]}/seguridad/auth`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ user, pwd }).toString(),
    })
    const value = str((body.body as Body | undefined)?.token)
    if (!value) throw new RuleError('Hacienda no aceptó el usuario o la contraseña.', 409, 'credentials_rejected')
    const bearer = value.startsWith('Bearer ') ? value : `Bearer ${value}`
    tokens.set(tokenKey, { value: bearer, until: Date.now() + TOKEN_MS })
    return bearer
  }
  async function post(path: string, payload: Body): Promise<MhAnswer> {
    let authorization: string
    try {
      authorization = await token()
    } catch (e) {
      if (e instanceof RuleError) throw e
      return { kind: 'unknown', message: 'No hay conexión con Hacienda.' }
    }
    try {
      const reply = await call(BASE[env] + path, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization }, body: JSON.stringify(payload),
      })
      if (reply.status === 401 || reply.status === 403) tokens.delete(tokenKey)
      return answerOf(reply)
    } catch {
      return { kind: 'unknown', message: 'Hacienda no respondió a tiempo.' }
    }
  }
  const ambiente = env === 'produccion' ? '01' : '00'
  const idEnvio = () => Math.floor(Date.now() / 1000)
  return {
    signs: true,
    send: (d) => post('/fesv/recepciondte', {
      ambiente, idEnvio: idEnvio(), version: d.version, tipoDte: d.type, documento: d.signed, codigoGeneracion: d.generationCode,
    }),
    query: (q) => post('/fesv/recepcion/consultadte', { nitEmisor: q.nit, tdte: q.type, codigoGeneracion: q.generationCode }),
    invalidate: (e) => post('/fesv/anulardte', { ambiente, idEnvio: idEnvio(), version: e.version, documento: e.signed }),
    contingency: (e) => post('/fesv/contingencia', { nit: e.nit, documento: e.signed }),
  }
}

export const clientFor = (ctx: Ctx, env: DteEnvironment): MhClient => (env === 'simulado' ? simulated : httpClient(ctx, env))

export const CREDENTIALS = ['user', 'password', 'certificate', 'certificatePassword'] as const
export const secretName = (env: string, name: (typeof CREDENTIALS)[number]) => `dte.${env}.${name}`
