'use client'

import { Alert } from '@/components/ui/feedback'
import { ENVIRONMENT_LABELS, type DteSetup } from './use-dte'

// What is missing before documents can be issued.
export function SetupNotice({ setup }: { setup: DteSetup | undefined }) {
  if (!setup) return null
  const { environment: env, missingProfile, hasResponsible } = setup
  const stored = env === 'simulado' ? null : setup.credentials[env]
  const missing = [
    missingProfile.length > 0 && `Complete en Empresas › Ficha fiscal: ${missingProfile.join(', ')}.`,
    !hasResponsible && 'Indique el responsable de invalidaciones y contingencias en Configuración.',
    stored && !(stored.user && stored.password) && 'Falta el usuario o la contraseña de la API de Hacienda.',
    stored && !(stored.certificate && stored.certificatePassword) && 'Falta el certificado de firma o su contraseña.',
  ].filter(Boolean) as string[]
  return (
    <div className="mb-3 flex flex-col gap-2">
      {env !== 'produccion' && <Alert kind="info">Ambiente: <b>{ENVIRONMENT_LABELS[env]}</b>. Los documentos no tienen validez fiscal.</Alert>}
      {missing.length > 0 && <Alert kind="warning"><p className="font-semibold">Para emitir documentos falta:</p><ul className="ml-4 list-disc">{missing.map((m) => <li key={m}>{m}</li>)}</ul></Alert>}
    </div>
  )
}
