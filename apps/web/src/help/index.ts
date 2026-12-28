import { activoFijoHelp } from './activo-fijo'
import { administracionHelp } from './administracion'
import { bancosHelp } from './bancos'
import { cobrosHelp } from './cobros'
import { contabilidadHelp } from './contabilidad'
import { cuentasPorPagarHelp } from './cuentas-por-pagar'
import { dteHelp } from './dte'
import { inventarioHelp } from './inventario'
import { ivaHelp } from './iva'
import { planillaHelp } from './planilla'
import { planillaRegistrosHelp } from './planilla-registros'
import { reportesInventarioHelp } from './reportes-inventario'
import { tercerosHelp } from './terceros'
import { ventasHelp } from './ventas'
import type { ScreenHelp } from './types'

export type { HelpTask, ScreenHelp } from './types'

// One file per module. A new module adds its file here; nothing else is needed.
export const SCREEN_HELP: ScreenHelp[] = [
  ...contabilidadHelp,
  ...tercerosHelp,
  ...bancosHelp,
  ...cuentasPorPagarHelp,
  ...inventarioHelp,
  ...ventasHelp,
  ...dteHelp,
  ...cobrosHelp,
  ...ivaHelp,
  ...planillaHelp,
  ...planillaRegistrosHelp,
  ...reportesInventarioHelp,
  ...activoFijoHelp,
  ...administracionHelp,
]

const byPath = new Map(SCREEN_HELP.map((h) => [h.path, h]))

export function helpForPath(pathname: string): ScreenHelp | undefined {
  return byPath.get(pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname)
}

// Section of the manual (public/manual.html) for a route: '/contabilidad/partidas' → 'contabilidad-partidas'.
export const manualAnchor = (path: string): string => path.replace(/^\/|\/$/g, '').replace(/\//g, '-')
