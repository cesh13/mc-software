import { RuleError } from '@accounting/shared/server'
import type { DteEnvironment } from '@accounting/shared'
import { readCertificate, signJson, type Certificate } from '../lib/certificate.js'
import { profileOf, secretsOf, type Ctx } from '../lib/context.js'
import { digits } from './build-parts.js'
import { clientFor, secretName } from './client.js'

export function certificateOf(ctx: Ctx, env: 'pruebas' | 'produccion'): Certificate {
  const secrets = secretsOf(ctx)
  const xml = secrets.get(secretName(env, 'certificate'))
  const password = secrets.get(secretName(env, 'certificatePassword'))
  if (!xml || !password) throw new RuleError('Falta cargar el certificado de firma (Factura electrónica › Configuración).', 409, 'certificate_missing')
  const cert = readCertificate(xml, password)
  if (digits(cert.nit) !== digits(profileOf(ctx).nit)) {
    throw new RuleError('El certificado de firma es de otro NIT que el de la ficha fiscal.', 409, 'certificate_other_nit')
  }
  return cert
}

// The simulator has nobody to verify a signature: the JSON travels as it is.
export function signFor(ctx: Ctx, env: DteEnvironment, json: string): string {
  return clientFor(ctx, env).signs ? signJson(json, certificateOf(ctx, env as 'pruebas' | 'produccion')) : json
}
