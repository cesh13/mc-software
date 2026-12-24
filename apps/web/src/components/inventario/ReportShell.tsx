'use client'

import type { ReactNode } from 'react'
import type { ReportDoc } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { useEmpresa } from '@/lib/empresa'
import { openPrintPreview } from '@/lib/print'
import { ExportButtons } from '@/components/ui/export-buttons'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { ActionToolbar } from '@/components/ui/toolbar'

// Frame of every inventory report: title, filters, print, states.
export function ReportShell(p: {
  title: string; subtitle: string; filters: ReactNode; loading: boolean; error: unknown; empty: boolean; children: ReactNode
  emptyMessage?: string
  // Builds the PDF / Excel document; null while there is no data. Omit to hide the buttons.
  exportDoc?: (() => ReportDoc) | null
}) {
  const { empresa } = useEmpresa()
  return (
    <div>
      <div className="hidden print:block">
        <h1 className="text-lg font-semibold">{empresa.name}</h1>
        <p className="text-sm">{p.title} · {p.subtitle}</p>
      </div>
      <PageHeader title={p.title} subtitle={empresa.name} />
      <div className="mb-3 flex flex-wrap items-end gap-3 print:hidden">
        <ActionToolbar actions={{ imprimir: openPrintPreview }} />
        {p.exportDoc !== undefined && <ExportButtons doc={p.loading || p.error != null || p.empty ? null : p.exportDoc} />}
        {p.filters}
      </div>
      {p.loading && <Loading />}
      {p.error != null && <Alert>{errorMessage(p.error)}</Alert>}
      {!p.loading && p.error == null && p.empty && <p className="py-6 text-sm text-gray-500">{p.emptyMessage ?? 'No hay datos para los filtros elegidos.'}</p>}
      {!p.empty && p.children}
    </div>
  )
}
