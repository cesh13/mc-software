// Who can do what on each screen, read from the permissions the modules declare.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { PermissionDef } from '@accounting/shared'
import * as rolesModule from '../../packages/shared/src/roles'

const roles = (rolesModule as { default?: typeof rolesModule }).default ?? rolesModule
const { CORE_PERMISSIONS, ROLE_LABELS, rolePackages } = roles
const SHOWN = ['supervisor', 'digitador_consulta', 'digitador', 'consulta'] as const

export type Access = { label: string; roles: string[] }

export async function readAccess(root: string): Promise<(permission: string) => Access[]> {
  const defs: PermissionDef[] = [...CORE_PERMISSIONS]
  for (const name of readdirSync(join(root, 'modules'))) {
    const file = join(root, 'modules', name, 'permissions.ts')
    if (name.startsWith('_') || !existsSync(file)) continue
    const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>
    defs.push(...Object.values(mod.default && typeof mod.default === 'object' ? { ...mod.default, ...mod } : mod).filter(Array.isArray).flat())
  }
  const byId = new Map(defs.map((d) => [d.id, d]))
  const access = (d: PermissionDef): Access => ({
    label: d.label,
    roles: SHOWN.filter((r) => d.packages.some((p) => rolePackages(r).includes(p))).map((r) => ROLE_LABELS[r]),
  })
  // The permission that opens the screen and the others on the same thing: 'gl.entry.view' → 'gl.entry.*'.
  // Core permissions have nothing in common but the prefix, so they go alone.
  return (permission) => {
    const own = byId.get(permission)
    if (!own) return []
    const prefix = permission.slice(0, permission.lastIndexOf('.') + 1)
    const rest = permission.startsWith('core.') ? [] : [...byId.values()].filter((d) => d !== own && d.id.startsWith(prefix))
    return [own, ...rest].map(access)
  }
}
