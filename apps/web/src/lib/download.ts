import { EXPORT_MIME, reportFileName, type ExportFormat, type ReportDoc } from '@accounting/shared'
import { ApiError, EMPRESA_KEY } from './api'
import { getApiBase } from './api-base'
import { getStored } from './local-store'

// Raw request with the session and the active empresa; throws ApiError like apiFetch.
export async function apiRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const empresaId = getStored(EMPRESA_KEY)
  const res = await fetch(`${getApiBase()}${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...(empresaId ? { 'X-Empresa-Id': empresaId } : {}), ...init.headers },
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
    throw new ApiError((body.error as string) ?? `Error ${res.status}`, res.status, body.code as string | undefined,
      body.issues as ApiError['issues'], body)
  }
  return res
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function downloadFile(path: string, name: string): Promise<void> {
  saveBlob(await (await apiRaw(path)).blob(), name)
}

// Sends what the screen shows and downloads it as PDF or Excel.
export async function exportReport(doc: ReportDoc, format: ExportFormat): Promise<void> {
  const res = await apiRaw(`/api/exports/${format}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc),
  })
  saveBlob(new Blob([await res.arrayBuffer()], { type: EXPORT_MIME[format] }), reportFileName(doc, format))
}
