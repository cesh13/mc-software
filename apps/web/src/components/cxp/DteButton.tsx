'use client'

import { useRef, useState } from 'react'
import { normalizeNit, normalizeNrc, readDtePurchase, type DtePurchase, type Party } from '@accounting/shared'
import { usePartySearch } from '@/components/terceros/use-parties'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/feedback'

// "Leer json" of the legacy screen: fills the purchase from the supplier's DTE.
export function DteButton({ onRead }: { onRead: (dte: DtePurchase, party: Party | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const search = usePartySearch()
  const [message, setMessage] = useState<{ kind: 'error' | 'info' | 'success'; text: string } | null>(null)

  async function read(file: File) {
    const dte = readDtePurchase(await file.text())
    if ('error' in dte) return setMessage({ kind: 'error', text: dte.error })
    const party = await findSupplier(dte)
    onRead(dte, party)
    setMessage(party
      ? { kind: 'success', text: `Se leyó el documento de ${party.name}. Revise los datos antes de grabar.` }
      : { kind: 'info', text: `El proveedor ${dte.supplier.name ?? ''} (NRC ${dte.supplier.nrc ?? 'sin dato'}) no está registrado. Agréguelo en Clientes y proveedores y vuelva a leer el archivo.` })
  }
  async function findSupplier({ supplier }: DtePurchase): Promise<Party | null> {
    const nrc = normalizeNrc(supplier.nrc)
    const nit = normalizeNit(supplier.nit)
    try {
      for (const q of [nrc, nit]) {
        if (!q) continue
        const { items } = await search({ q, role: 'supplier', limit: 20 })
        const hit = items.find((x) => (nrc && normalizeNrc(x.nrc) === nrc) || (nit && normalizeNit(x.nit) === nit))
        if (hit) return hit
      }
    } catch {
      // The person still can pick the supplier by hand.
    }
    return null
  }
  return (
    <>
      <Button onClick={() => input.current?.click()}>Leer DTE (JSON)</Button>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Archivo del DTE" onChange={(e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) void read(file)
      }} />
      {message && <div className="basis-full"><Alert kind={message.kind}>{message.text}</Alert></div>}
    </>
  )
}
