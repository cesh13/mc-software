// The part of JSON Schema draft-07 that Hacienda's schemas use. Kept here instead
// of a library because amounts need exact `multipleOf` and messages in Spanish.
import { Decimal } from 'decimal.js'

type Schema = Record<string, unknown>
export type SchemaIssue = { path: string; message: string }

const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)

function matchesType(v: unknown, type: string): boolean {
  if (type === 'integer') return typeof v === 'number' && Number.isInteger(v)
  return typeOf(v) === type
}

function checkNumber(v: number, s: Schema): string | null {
  const n = (k: string) => s[k] as number | undefined
  if (n('minimum') !== undefined && v < n('minimum')!) return `debe ser al menos ${n('minimum')}`
  if (n('maximum') !== undefined && v > n('maximum')!) return `no puede pasar de ${n('maximum')}`
  if (n('exclusiveMinimum') !== undefined && v <= n('exclusiveMinimum')!) return `debe ser mayor que ${n('exclusiveMinimum')}`
  if (n('exclusiveMaximum') !== undefined && v >= n('exclusiveMaximum')!) return `debe ser menor que ${n('exclusiveMaximum')}`
  if (n('multipleOf') !== undefined && !new Decimal(v).mod(n('multipleOf')!).isZero()) return `lleva más decimales de los permitidos (${n('multipleOf')})`
  return null
}

function checkString(v: string, s: Schema): string | null {
  const length = [...v].length
  if (length < ((s.minLength as number) ?? 0)) return `debe tener al menos ${s.minLength} caracteres`
  if (length > ((s.maxLength as number) ?? Infinity)) return `admite hasta ${s.maxLength} caracteres`
  if (s.pattern && !new RegExp(s.pattern as string).test(v)) return 'no tiene el formato que pide Hacienda'
  if (s.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'no es una fecha válida'
  return null
}

export function checkSchema(value: unknown, s: Schema, path = ''): SchemaIssue[] {
  const fail = (message: string): SchemaIssue[] => [{ path: path || '(documento)', message }]
  if (s.type) {
    const types = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string]
    if (!types.some((t) => matchesType(value, t))) return fail(value === null ? 'es obligatorio' : 'tiene un tipo de dato incorrecto')
  }
  if ('const' in s && value !== s.const) return fail(`debe ser ${String(s.const)}`)
  if (s.enum && !(s.enum as unknown[]).includes(value)) return fail('no está en la lista de valores permitidos')
  if (typeof value === 'number') {
    const e = checkNumber(value, s)
    return e ? fail(e) : []
  }
  if (typeof value === 'string') {
    const e = checkString(value, s)
    return e ? fail(e) : []
  }
  if (Array.isArray(value)) return checkArray(value, s, path, fail)
  if (value && typeof value === 'object') return checkObject(value as Schema, s, path)
  return []
}

function checkArray(value: unknown[], s: Schema, path: string, fail: (m: string) => SchemaIssue[]): SchemaIssue[] {
  if (value.length < ((s.minItems as number) ?? 0)) return fail(`necesita al menos ${s.minItems} elemento(s)`)
  if (value.length > ((s.maxItems as number) ?? Infinity)) return fail(`admite hasta ${s.maxItems} elementos`)
  if (s.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) return fail('tiene elementos repetidos')
  return s.items ? value.flatMap((v, i) => checkSchema(v, s.items as Schema, `${path}[${i + 1}]`)) : []
}

function checkObject(value: Schema, s: Schema, path: string): SchemaIssue[] {
  const props = (s.properties as Record<string, Schema>) ?? {}
  const at = (k: string) => (path ? `${path}.${k}` : k)
  const issues: SchemaIssue[] = []
  for (const k of (s.required as string[]) ?? []) if (!(k in value)) issues.push({ path: at(k), message: 'falta' })
  for (const [k, v] of Object.entries(value)) {
    if (props[k]) issues.push(...checkSchema(v, props[k], at(k)))
    else if (s.additionalProperties === false) issues.push({ path: at(k), message: 'no pertenece a este documento' })
  }
  if (s.oneOf && (s.oneOf as Schema[]).filter((o) => !checkSchema(value, o, path).length).length !== 1) {
    issues.push({ path: path || '(documento)', message: 'combina datos que no pueden ir juntos' })
  }
  return issues
}
