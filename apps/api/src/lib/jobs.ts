import { and, eq } from 'drizzle-orm'
import type { Db, ServiceContext } from '@accounting/shared/server'
import { coreEmpresas } from '../db/schema.js'
import { activeModuleIds, type ModuleCatalog } from './activation.js'
import { writeAudit } from './audit.js'
import type { ServiceDirectory } from './services.js'

// Who background work is recorded as in the audit trail.
export const SYSTEM_USER = 'sistema'

type Deps = { db: () => Db; catalog: ModuleCatalog; directory: ServiceDirectory }

// Runs every job of the modules once, for each empresa where the module is active.
export async function runJobs(d: Deps, only?: string): Promise<void> {
  const db = d.db()
  const empresas = db.select({ id: coreEmpresas.id }).from(coreEmpresas).where(and(eq(coreEmpresas.isActive, true))).all()
  for (const { id: empresaId } of empresas) {
    const active = activeModuleIds(db, empresaId, d.catalog)
    const services = d.directory.forActive(active)
    const ctx: ServiceContext = {
      db, empresaId, userId: SYSTEM_USER, role: 'owner', services, can: () => true,
      audit: (entry, tx) => writeAudit(tx ?? db, { userId: SYSTEM_USER, empresaId }, entry),
    }
    for (const m of d.catalog.manifests) {
      if (!active.has(m.id)) continue
      for (const job of m.jobs ?? []) {
        if (only && job.id !== only) continue
        try {
          await (await job.load())(ctx)
        } catch (err) {
          // One empresa or job failing must not stop the others.
          console.error(`[jobs] ${job.id}:`, err)
        }
      }
    }
  }
}

// Starts the timers of every declared job; returns the function that stops them.
export function startJobs(d: Deps): () => void {
  const timers = d.catalog.manifests.flatMap((m) => m.jobs ?? []).map((job) => {
    let busy = false
    return setInterval(async () => {
      if (busy) return // the previous round is still working
      busy = true
      try {
        await runJobs(d, job.id)
      } catch (err) {
        console.error(`[jobs] ${job.id}:`, err)
      } finally {
        busy = false
      }
    }, job.everyMs)
  })
  return () => timers.forEach(clearInterval)
}
