'use client'

import { useRef, useState } from 'react'
import { TAX_BOOK_LABELS, TAX_IMPORT_COLUMNS, periodLabel, type TaxImportBook, type TaxImportResult } from '@accounting/shared'
import { apiFetch, errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { useWorkPeriod } from '@/lib/work-period'
import { Button } from '@/components/ui/button'
import { PeriodInput } from '@/components/ui/date-input'
import { Alert, PageHeader } from '@/components/ui/feedback'
import { Field, Select } from '@/components/ui/form'
import { readJsonFile } from './files'
import { ImportResult } from './ImportResult'
import { TAX_API, useTaxMutation } from './use-tax'

type Source = 'json' | TaxImportBook
type FileRow = { name: string; document: unknown }

const HEADING = /fecha/i
// Rows from Excel come with tabs; from a CSV, with semicolons. A heading row is dropped.
const cells = (text: string) => {
  const rows = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/\t|;/))
  return HEADING.test(rows[0]?.[0] ?? '') ? rows.slice(1) : rows
}

// Many documents at once: the JSON files of the DTE, or rows pasted from Excel.
export function ImportScreen() {
  const { empresa } = useEmpresa()
  const [period, setPeriod] = useWorkPeriod()
  const [source, setSource] = useState<Source>('json')
  const [files, setFiles] = useState<FileRow[]>([])
  const [text, setText] = useState('')
  const [readError, setReadError] = useState<string | null>(null)
  const [result, setResult] = useState<TaxImportResult | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const rows = cells(text)
  const run = useTaxMutation((dryRun: boolean) => source === 'json'
    ? apiFetch<TaxImportResult>(`${TAX_API}/entries/import-dte`, { json: { period, dryRun, files } })
    : apiFetch<TaxImportResult>(`${TAX_API}/entries/import-rows`, { json: { book: source, period, dryRun, rows } }))
  const count = source === 'json' ? files.length : rows.length
  const change = () => { setResult(null); run.reset() }

  async function go(dryRun: boolean) {
    setResult(null)
    try { setResult(await run.mutateAsync(dryRun)) } catch { /* shown below */ }
  }
  async function pick(list: FileList | null) {
    change()
    setReadError(null)
    try {
      setFiles(await Promise.all(Array.from(list ?? []).map(async (f) => ({ name: f.name, document: await readJsonFile(f) }))))
    } catch (err) {
      setFiles([])
      setReadError(errorMessage(err))
    }
  }
  return (
    <div className="max-w-5xl">
      <PageHeader title="Subir documentos al IVA" subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="Qué va a subir">
          <Select value={source} onChange={(e) => { setSource(e.target.value as Source); change() }}>
            <option value="json">Archivos JSON de documentos electrónicos</option>
            {(Object.keys(TAX_IMPORT_COLUMNS) as TaxImportBook[]).map((b) => <option key={b} value={b}>{TAX_BOOK_LABELS[b]}, desde Excel</option>)}
          </Select>
        </Field>
        <Field label="Mes del libro"><PeriodInput value={period} onChange={(p) => { setPeriod(p); change() }} /></Field>
      </div>
      {source === 'json' ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-gray-300 p-4 text-sm">
          <Button onClick={() => input.current?.click()}>Elegir archivos…</Button>
          <input ref={input} type="file" multiple accept=".json,application/json" className="hidden" aria-label="Archivos JSON"
            onChange={(e) => { void pick(e.target.files); e.target.value = '' }} />
          <span className="text-gray-600">
            {files.length ? `Archivos elegidos: ${files.length}.` : 'Elija todos los que quiera, recibidos y emitidos: cada uno va a su libro.'}
          </span>
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-gray-700">
            Ordene así las columnas en Excel: {TAX_IMPORT_COLUMNS[source].map((c, i) => <span key={c}>{i > 0 && ' · '}<b className="font-medium">{c}</b></span>)}
          </p>
          <Field label="Pegue aquí las filas">
            <textarea value={text} rows={12} spellCheck={false} onChange={(e) => { setText(e.target.value); change() }}
              className="w-full rounded-md border border-gray-300 p-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </Field>
        </>
      )}
      <div className="my-3 flex items-center gap-2">
        <Button disabled={!count || run.isPending} onClick={() => void go(true)}>Revisar ({count})</Button>
        <Button variant="primary" disabled={!result?.dryRun || !result.accepted || run.isPending} onClick={() => void go(false)}>
          Grabar{result?.dryRun ? ` ${result.accepted}` : ''}
        </Button>
        {run.isPending && <span className="text-sm text-gray-500">Procesando…</span>}
      </div>
      {readError && <Alert>{readError}</Alert>}
      {run.error != null && <Alert>{errorMessage(run.error)}</Alert>}
      {result && <ImportResult result={result} period={periodLabel(period)} />}
    </div>
  )
}
