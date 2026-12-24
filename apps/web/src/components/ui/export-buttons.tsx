'use client'

import { useState } from 'react'
import { FileSpreadsheet, FileText } from 'lucide-react'
import type { ExportFormat, ReportDoc } from '@accounting/shared'
import { errorMessage } from '@/lib/api'
import { exportReport } from '@/lib/download'
import { Button } from './button'

const FORMATS: { id: ExportFormat; label: string; title: string; icon: typeof FileText }[] = [
  { id: 'pdf', label: 'PDF', title: 'Descargar este reporte en PDF', icon: FileText },
  { id: 'xlsx', label: 'Excel', title: 'Descargar este reporte en Excel', icon: FileSpreadsheet },
]

// PDF and Excel buttons of a report. `doc` builds the document from what is on
// screen when clicked; null or undefined (no data yet) disables them.
export function ExportButtons({ doc }: { doc: (() => ReportDoc) | null | undefined }) {
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(format: ExportFormat) {
    if (!doc) return
    setBusy(format)
    setError(null)
    try {
      await exportReport(doc(), format)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {FORMATS.map(({ id, label, title, icon: Icon }) => (
        <Button key={id} title={title} disabled={!doc || busy !== null} onClick={() => void run(id)}>
          <Icon size={14} /> {busy === id ? 'Generando…' : label}
        </Button>
      ))}
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
    </div>
  )
}
