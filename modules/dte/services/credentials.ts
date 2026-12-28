import type { z } from 'zod'
import type { dteCredentialsInput } from '@accounting/shared'
import { RuleError } from '@accounting/shared/server'
import { readCertificate } from '../lib/certificate.js'
import { environmentOf, inTx, profileOf, secretsOf, settingsOf, type Ctx } from '../lib/context.js'
import { digits } from './build-parts.js'
import { CREDENTIALS, secretName } from './client.js'

export function saveCredentials(ctx: Ctx, input: z.output<typeof dteCredentialsInput>): void {
  const { environment: env } = input
  const stored = secretsOf(ctx)
  const certificate = input.certificate ?? stored.get(secretName(env, 'certificate'))
  const password = input.certificatePassword ?? stored.get(secretName(env, 'certificatePassword'))
  // Checked before storing, so a wrong password is found here and not at the first sale.
  if ((input.certificate || input.certificatePassword) && certificate && password) {
    const cert = readCertificate(certificate, password)
    if (digits(cert.nit) !== digits(profileOf(ctx).nit)) {
      throw new RuleError('El certificado es de otro NIT que el de la ficha fiscal de la empresa.', 409, 'certificate_other_nit')
    }
  }
  inTx(ctx, (tx) => {
    for (const name of CREDENTIALS) if (input[name]) secretsOf(tx).set(secretName(env, name), input[name])
  })
}

// Only whether each value exists; the values never leave the server.
export function setupStatus(ctx: Ctx) {
  const secrets = secretsOf(ctx)
  const p = profileOf(ctx)
  const has = (env: string) => Object.fromEntries(CREDENTIALS.map((n) => [n, secrets.has(secretName(env, n))]))
  const need: [string, string][] = [
    ['razón social', p.legalName], ['NIT', p.nit], ['NRC', p.nrc], ['código de actividad económica', p.economicActivityCode],
    ['departamento', p.departmentCode], ['municipio', p.municipalityCode], ['distrito', p.districtCode], ['dirección', p.address],
    ['teléfono', p.phone], ['correo', p.email],
  ]
  return {
    environment: environmentOf(ctx), credentials: { pruebas: has('pruebas'), produccion: has('produccion') },
    missingProfile: need.filter(([, v]) => !v.trim()).map(([k]) => k), hasResponsible: settingsOf(ctx).get('dte', 'responsible') !== null,
  }
}
