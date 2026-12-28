'use client'

import { useState } from 'react'
import { errorMessage } from '@/lib/api'
import { useApi } from '@/lib/use-api'
import { Button } from '@/components/ui/button'
import { Alert, Dialog, Loading } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { DTE, ENVIRONMENT_LABELS, type Gap } from './use-dte'

const THIS_YEAR = new Date().getFullYear()

// Correlatives that were skipped, or used by documents Hacienda never accepted.
export function GapsDialog({ onClose }: { onClose: () => void }) {
  const [year, setYear] = useState(String(THIS_YEAR))
  const list = useApi<Gap[]>(`${DTE}/documents/gaps`, { year })
  return (
    <Dialog open wide title="Revisar numeración" onClose={onClose} footer={<Button onClick={onClose}>Cerrar (Esc)</Button>}>
      <div className="flex flex-col gap-3">
        <Field label="Año" className="w-32"><Select value={year} onChange={(e) => setYear(e.target.value)}>{[0, 1, 2, 3].map((n) => <option key={n}>{THIS_YEAR - n}</option>)}</Select></Field>
        {list.isLoading && <Loading />}
        {list.error != null && <Alert>{errorMessage(list.error)}</Alert>}
        {list.data?.length === 0 && <p className="text-sm text-gray-600">No se emitieron documentos en ese año.</p>}
        {!!list.data?.length && (
          <Table aria-label="Numeración">
            <thead><tr><Th>Correlativo</Th><Th>Ambiente</Th><Th className="w-36">Usados</Th><Th>Números saltados</Th><Th>Sin aceptar</Th></tr></thead>
            <tbody>{list.data.map((g) => (
              <tr key={g.environment + g.series}>
                <Td className="font-mono text-xs">{g.series}</Td><Td>{ENVIRONMENT_LABELS[g.environment]}</Td><Td>Del {g.first} al {g.last}</Td>
                <Td>{g.missing.length ? g.missing.join(', ') : 'Ninguno'}</Td><Td className="font-mono text-xs">{g.unused.length ? g.unused.join(', ') : 'Ninguno'}</Td>
              </tr>))}</tbody>
          </Table>
        )}
      </div>
    </Dialog>
  )
}
