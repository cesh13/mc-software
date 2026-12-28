import type { ExportedFile } from '@accounting/shared/server'

// Always a download, never rendered by the browser in the app's origin.
export function attachment(file: ExportedFile): Response {
  const ascii = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]|["\\]/g, '_')
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mime,
      'Content-Length': String(file.bytes.length),
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16)}`)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  })
}
