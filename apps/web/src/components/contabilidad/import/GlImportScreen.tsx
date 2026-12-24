'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import type { ChartImportInput, EntryImportInput, GlImportResult } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { saveBlob } from '@/lib/download'
import { useEmpresa } from '@/lib/empresa'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Checkbox, Field, Select } from '@/components/ui/form'
import { Table, Td, Th } from '@/components/ui/table'
import { GL_API } from '../reports/api'
import { COLUMNS, readText, rowsOf, sampleFile, type ImportKind } from './formats'
import { ImportResultPanel } from './ImportResultPanel'

const COA_IMPORT = '/api/chart-of-accounts/accounts/import'

// Importar catálogo and Subir partida contable. Review first, then all or nothing.
export function GlImportScreen() {
  const { empresa } = useEmpresa()
  const { can } = usePermissions()
  const qc = useQueryClient()
  const [pick, setKind] = useState<ImportKind | null>(null)
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [onExisting, setOnExisting] = useState<NonNullable<ChartImportInput['onExisting']>>('error')
  const [inferParent, setInferParent] = useState(false)
  const [unbalanced, setUnbalanced] = useState<NonNullable<EntryImportInput['unbalanced']>>('error')
  const [result, setResult] = useState<GlImportResult | null>(null)
  const allowed: ImportKind[] = [...(can('gl.entry.import') ? ['entries' as const] : []), ...(can('coa.import.run') ? ['chart' as const] : [])]
  const kind = pick ?? allowed[0] ?? 'entries'
  const rows = useMemo(() => rowsOf[kind](text), [kind, text])

  const run = useMutation({
    mutationFn: (dryRun: boolean) => kind === 'chart'
      ? apiFetch<GlImportResult>(COA_IMPORT, { json: { rows, onExisting, inferParent, dryRun } })
      : apiFetch<GlImportResult>(`${GL_API}/entries/import`, { json: { rows, unbalanced, dryRun } }),
    onMutate: () => setResult(null),
    onSuccess: (r) => {
      setResult(r)
      if (r.dryRun || r.problems.length) return
      // Leaves nothing to import twice by accident.
      setText('')
      setFileName('')
      for (const key of ['coa', 'gl', 'gl-report', 'gl-periods']) void qc.invalidateQueries({ queryKey: [key] })
    },
  })
  function change(fn: () => void) {
    fn()
    setResult(null)
    run.reset()
  }
  async function load(file: File | undefined) {
    if (!file) return
    const content = await readText(file)
    change(() => {
      setText(content)
      setFileName(file.name)
    })
  }
  const reviewed = result?.dryRun && !result.problems.length

  if (!allowed.length) {
    return (
      <div className="max-w-4xl">
        <PageHeader title="Importar a contabilidad" subtitle={empresa.name} />
        <Alert kind="warning">No tiene permiso para importar.</Alert>
      </div>
    )
  }
  return (
    <div className="max-w-5xl">
      <PageHeader title="Importar a contabilidad" subtitle={empresa.name} />
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <Field label="Qué importa">
          <Select value={kind} onChange={(e) => change(() => setKind(e.target.value as ImportKind))}>
            {allowed.includes('entries') && <option value="entries">Partidas</option>}
            {allowed.includes('chart') && <option value="chart">Catálogo de cuentas</option>}
          </Select>
        </Field>
        {kind === 'chart' ? (
          <>
            <Field label="Si la cuenta ya existe">
              <Select value={onExisting} onChange={(e) => change(() => setOnExisting(e.target.value as typeof onExisting))}>
                <option value="error">Avisar y no importar</option>
                <option value="omitir">Dejarla como está</option>
                <option value="renombrar">Cambiarle el nombre</option>
              </Select>
            </Field>
            <Checkbox label="Deducir la cuenta padre por el código" checked={inferParent} onChange={(e) => change(() => setInferParent(e.target.checked))} />
          </>
        ) : (
          <Field label="Si una partida no cuadra">
            <Select value={unbalanced} onChange={(e) => change(() => setUnbalanced(e.target.value as typeof unbalanced))}>
              <option value="error">Avisar y no importar</option>
              <option value="borrador">Guardarla como borrador</option>
            </Select>
          </Field>
        )}
        <Button onClick={() => saveBlob(sampleFile(kind), kind === 'chart' ? 'ejemplo-catalogo.csv' : 'ejemplo-partidas.csv')}>
          <Download size={14} /> Descargar ejemplo
        </Button>
      </div>
      <p className="mb-1 text-sm text-gray-700">El archivo lleva las columnas en este orden:</p>
      <Table className="text-xs">
        <thead><tr>{COLUMNS[kind].map((c) => <Th key={c.name}>{c.name}</Th>)}</tr></thead>
        <tbody><tr>{COLUMNS[kind].map((c) => <Td key={c.name} className="text-gray-600">{c.example}{c.optional && <span className="block text-gray-400">(opcional)</span>}</Td>)}</tr></tbody>
      </Table>
      <div className="mt-4 flex flex-col gap-3">
        <Field label="Archivo CSV" className="max-w-md">
          <input
            key={fileName ? 'loaded' : 'empty'}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="text-sm"
            onChange={(e) => void load(e.target.files?.[0])}
          />
        </Field>
        <Field label="O pegue aquí las filas copiadas de Excel">
          <textarea
            value={text}
            rows={10}
            spellCheck={false}
            onChange={(e) => change(() => setText(e.target.value))}
            className="w-full whitespace-pre rounded-md border border-gray-300 p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </Field>
        <div className="flex items-center gap-2">
          <Button disabled={!rows.length || run.isPending} onClick={() => run.mutate(true)}>Revisar ({rows.length} {rows.length === 1 ? 'fila' : 'filas'})</Button>
          <Button variant="primary" disabled={!reviewed || run.isPending} onClick={() => run.mutate(false)}>Importar</Button>
          {run.isPending && <span className="text-sm text-gray-500">Procesando…</span>}
        </div>
        {run.error != null && <Alert>{errorMessage(run.error)}</Alert>}
        {result && <ImportResultPanel kind={kind} result={result} />}
      </div>
    </div>
  )
}
