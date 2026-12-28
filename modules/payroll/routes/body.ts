import type { Context } from 'hono'
import type { z } from 'zod'
import { RuleError } from '@accounting/shared/server'

export async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new RuleError('El cuerpo de la solicitud no es JSON válido.', 400, 'invalid_json')
  }
}

// Only the fields that came in the body: a schema default must not overwrite what is saved.
export function parsePatch<T extends z.ZodObject>(schema: T, body: unknown): Partial<z.output<T>> {
  const parsed = schema.partial().parse(body) as Record<string, unknown>
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => k in (body as object))) as Partial<z.output<T>>
}
