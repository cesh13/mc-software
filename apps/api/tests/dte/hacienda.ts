// A local double of Hacienda's service. Tests never use the network, and the
// certificate is generated here and thrown away.
import { createHash, createVerify, generateKeyPairSync, type KeyObject } from 'node:crypto'
import { useFetch } from '../../../../modules/dte/services/client.js'
import { ok, setup } from '../sales/helpers.js'

export const NIT = '06140101901011'
const PASSWORD = 'clave-de-prueba'

export function fakeCertificate(nit = NIT) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const encoded = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')
  const hash = createHash('sha512').update(PASSWORD).digest('hex')
  return { publicKey, xml: `<CertificadoMH><nit>${nit}</nit><privateKey><encodied>${encoded}</encodied><clave>${hash}</clave></privateKey></CertificadoMH>` }
}

export function readSigned(jws: string, key: KeyObject) {
  const [head, body, signature] = jws.split('.') as [string, string, string]
  const valid = createVerify('RSA-SHA512').update(`${head}.${body}`).verify(key, Buffer.from(signature, 'base64url'))
  return { valid, json: JSON.parse(Buffer.from(body, 'base64url').toString()) }
}

export type Mode = 'accept' | 'reject' | 'down' | 'lost-answer'
export async function hacienda() {
  const w = await setup()
  const cert = fakeCertificate()
  const state = { mode: 'accept' as Mode, known: new Map<string, string>(), calls: [] as { path: string; body: any }[] }
  const seal = () => createHash('sha256').update(String(Math.random())).digest('hex').slice(0, 40).toUpperCase()
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  useFetch(async (input, init) => {
    const path = new URL(String(input)).pathname
    if (state.mode === 'down') throw new Error('sin conexión')
    if (path === '/seguridad/auth') return reply({ status: 'OK', body: { token: 'Bearer prueba' } })
    const body = JSON.parse(String(init!.body))
    state.calls.push({ path, body })
    if (path === '/fesv/recepcion/consultadte') {
      const known = state.known.get(body.codigoGeneracion)
      return known ? reply({ estado: 'PROCESADO', selloRecibido: known }) : reply({ mensaje: 'no existe' }, 404)
    }
    if (state.mode === 'reject') return reply({ estado: 'RECHAZADO', codigoMsg: '020', descripcionMsg: 'CORREO NO VÁLIDO', observaciones: ['receptor.correo'] }, 400)
    const s = seal()
    if (path === '/fesv/recepciondte') state.known.set(body.codigoGeneracion, s)
    if (state.mode === 'lost-answer') throw new Error('se cortó la respuesta')
    return reply({ estado: path.endsWith('contingencia') ? 'RECIBIDO' : 'PROCESADO', selloRecibido: s })
  })
  await w.set('dte', 'environment', 'pruebas')
  await ok(w.t, '/api/dte/credentials', { environment: 'pruebas', user: NIT, password: 'x', certificate: cert.xml, certificatePassword: PASSWORD }, 'PUT')
  // Makes everything in the queue due now, as if the waiting time had passed.
  const round = async () => {
    w.t.sqlite.exec("update dte_documents set next_attempt_at = '2000-01-01' where next_attempt_at is not null")
    await w.t.jobs('dte.queue')
  }
  const rows = () => ok(w.t, '/api/dte/documents') as Promise<any[]>
  return { ...w, cert, state, round, rows }
}
