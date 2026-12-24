import type { SqlHandle } from '../contac/types.js'

export type EmpresaRow = { id: string; siglas: string }

// Empresa an importer writes to: the one asked for, else the only active one.
export function resolveEmpresa(db: SqlHandle, o: { empresaId?: string; siglas?: string }): EmpresaRow {
  if (o.empresaId || o.siglas) {
    const row = (o.empresaId
      ? db.prepare('SELECT id, siglas FROM core_empresas WHERE id = ?').get(o.empresaId)
      : db.prepare('SELECT id, siglas FROM core_empresas WHERE siglas = ?').get(o.siglas)) as EmpresaRow | undefined
    if (!row) throw new Error(`La empresa ${o.empresaId ?? o.siglas} no existe en la plataforma.`)
    return row
  }
  const rows = db.prepare('SELECT id, siglas FROM core_empresas WHERE is_active = 1').all() as EmpresaRow[]
  if (rows.length !== 1) {
    throw new Error(rows.length === 0
      ? 'No hay empresas en la plataforma; importe primero CONTAC o cree la empresa.'
      : `Hay ${rows.length} empresas; indique cuál con --siglas.`)
  }
  return rows[0]!
}
