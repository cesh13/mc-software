// Attachments (docs/sistema/exportaciones.md §2). Browser-safe.

export const FILE_MAX_BYTES = 15 * 1024 * 1024

// Accepted extensions and the type each one is served with. No HTML, SVG or programs.
export const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  csv: 'text/csv',
  txt: 'text/plain',
  json: 'application/json',
  xml: 'application/xml',
  zip: 'application/zip',
}

export const fileExtension = (name: string): string => /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? ''

export type StoredFile = {
  id: string
  entity: string
  entityId: string
  name: string
  mime: string
  size: number
  sha256: string
  createdBy: string
  createdByName: string | null
  createdAt: string
}

// Kind of record that accepts attachments, declared in the module's manifest.
export type AttachmentDef = {
  // e.g. 'gl.entry'
  entity: string
  // Spanish, e.g. 'Partida contable'
  label: string
  // Fine permissions to see / to add and remove its attachments.
  view: string
  edit: string
}

const defs = new Map<string, AttachmentDef>()
export function registerAttachments(list: readonly AttachmentDef[]): void {
  for (const d of list) defs.set(d.entity, d)
}
export const attachmentDef = (entity: string): AttachmentDef | undefined => defs.get(entity)
