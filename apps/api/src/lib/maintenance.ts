import { createMiddleware } from 'hono/factory'

// While a restore is being prepared nothing else may write: it would be lost.
let reason: string | null = null

export const setMaintenance = (message: string | null): void => { reason = message }

export const maintenanceGuard = createMiddleware(async (c, next) => {
  if (reason && c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') {
    return c.json({ error: reason, code: 'maintenance' }, 503)
  }
  await next()
})
