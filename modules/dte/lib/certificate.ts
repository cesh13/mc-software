// Hacienda's signing certificate (an XML file) and the signature of documents:
// a compact JWS with RS512 over the JSON, as its own signer produces.
import { createHash, createPrivateKey, sign, type KeyObject } from 'node:crypto'
import { RuleError } from '@accounting/shared/server'

const tag = (xml: string, name: string) =>
  new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml)?.[1]?.trim() ?? null

export type Certificate = { nit: string; key: KeyObject }

export function readCertificate(xml: string, password: string): Certificate {
  // The nested <certificado> block repeats tag names.
  const body = xml.replace(/<certificado>[\s\S]*?<\/certificado>/, '')
  const nit = tag(body, 'nit')
  const block = tag(body, 'privateKey')
  const encoded = block && tag(block, 'encodied')
  const hash = block && tag(block, 'clave')
  if (!nit || !encoded || !hash) throw new RuleError('El archivo no es un certificado de firma de Hacienda (.crt).', 400, 'certificate_invalid')
  if (createHash('sha512').update(password).digest('hex') !== hash.toLowerCase()) {
    throw new RuleError('La contraseña del certificado no es correcta.', 400, 'certificate_password')
  }
  try {
    return { nit, key: createPrivateKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'pkcs8' }) }
  } catch {
    throw new RuleError('No se pudo leer la llave del certificado.', 400, 'certificate_invalid')
  }
}

export function signJson(json: string, cert: Certificate): string {
  const input = `${Buffer.from('{"alg":"RS512"}').toString('base64url')}.${Buffer.from(json).toString('base64url')}`
  return `${input}.${sign('sha512', Buffer.from(input), cert.key).toString('base64url')}`
}
