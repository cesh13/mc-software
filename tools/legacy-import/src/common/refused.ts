// The empresa has data the import would step on; nothing was written.
export class ImportRefusedError extends Error {
  readonly code = 'ya_importado'
}
