import type { Finding } from '@accounting/shared'
import type { InventoryImportReport, StockDifference } from '../inventory/types.js'

// Findings of the inventory importer (docs/sistema/migracion.md).

const SAMPLE_LIMIT = 500
type Rule = Pick<Finding, 'severity' | 'title' | 'recommendation' | 'questionRef'>

const RULES: Record<string, Rule> = {
  tabla_faltante: { severity: 'decidir', title: 'Tablas de inventario faltantes', recommendation: 'Se importa sin ellas; confirmar que la copia está completa.' },
  cantidad_cero: { severity: 'info', title: 'Movimientos con cantidad cero', recommendation: 'No se importan: no mueven existencia.' },
  cantidad_negativa: { severity: 'decidir', title: 'Movimientos con cantidad negativa', recommendation: 'No se importaron; revisar qué representan.' },
  sin_direccion: { severity: 'decidir', title: 'Movimientos que no dicen si son entrada o salida', recommendation: 'No se importaron; revisar en el sistema anterior.' },
  sin_fecha: { severity: 'info', title: 'Movimientos sin fecha', recommendation: 'Se usó la fecha del encabezado o la del movimiento anterior.' },
  sin_fecha_omitido: { severity: 'decidir', title: 'Movimientos sin fecha que no se pudieron ubicar', recommendation: 'No se importaron; completar la fecha en el sistema anterior.' },
  bodega_no_encontrada: { severity: 'decidir', title: 'Movimientos de bodegas que no existen', recommendation: 'Se creó una bodega inactiva; decir a cuál corresponden.' },
  producto_no_encontrado: { severity: 'decidir', title: 'Movimientos de productos que no existen', recommendation: 'Se creó el producto inactivo; decir a cuál corresponden.' },
  producto_sin_codigo: { severity: 'info', title: 'Productos sin código', recommendation: 'No se importan.' },
  producto_sin_nombre: { severity: 'info', title: 'Productos sin descripción', recommendation: 'Completar la descripción.' },
  producto_sin_grupo: { severity: 'info', title: 'Productos sin grupo', recommendation: 'Se importan sin grupo; asignarlo ayuda a heredar las cuentas.' },
  codigo_con_simbolos: { severity: 'info', title: 'Códigos de producto con espacios o símbolos', recommendation: 'Se conserva el código; al modificar el producto habrá que cambiarlo.' },
  producto_sin_cuenta: { severity: 'decidir', title: 'Productos sin cuenta de inventario', recommendation: 'Asignar la cuenta en el grupo o en el producto: sin ella no se podrán grabar movimientos con partida.', questionRef: 'INV 46' },
  cuenta_no_encontrada: { severity: 'decidir', title: 'Cuentas de productos que no están en el catálogo', recommendation: 'Se importan sin esa cuenta; el contador debe decir la correcta.' },
  servicio_con_movimientos: { severity: 'info', title: 'Servicios que tuvieron movimientos', recommendation: 'Se conserva su historia; un servicio no sale en los reportes de existencias.' },
  concepto_no_encontrado: { severity: 'decidir', title: 'Conceptos que no están en el catálogo', recommendation: 'Se creó un tipo de movimiento con ese código; ponerle nombre.', questionRef: 'INV 35' },
  concepto_en_otra_direccion: { severity: 'info', title: 'Conceptos usados en la dirección contraria', recommendation: 'Se creó un tipo aparte para esos movimientos.' },
  transferencia_sin_pareja: { severity: 'decidir', title: 'Transferencias con una sola parte', recommendation: 'Se importa como entrada o salida sola; revisar qué bodega falta.', questionRef: 'INV 34' },
  numero_repetido: { severity: 'info', title: 'Documentos con número repetido', recommendation: 'Se agregó /2, /3… al número; se conserva la llave anterior.' },
  proveedor_no_encontrado: { severity: 'info', title: 'Compras con proveedor que no se encontró', recommendation: 'Se importan sin proveedor; importar antes Clientes y proveedores.' },
  documento_cambiado: { severity: 'decidir', title: 'Documentos que cambiaron desde la importación anterior', recommendation: 'No se tocaron; para traer los cambios marque "Reemplazar la importación anterior".' },
}

const stock = (d: StockDifference) => `${d.item}: ${d.warehouses.map((w) => `bodega ${w}`).join('; ')}`
const cost = (d: StockDifference) => `${d.item}: ${d.legacyCost} / ${d.computedCost}`

export function inventoryFindings(r: InventoryImportReport): Finding[] {
  const out: Finding[] = Object.entries(r.warnings).map(([code, b]) => ({
    key: `inventory:${code}`, ...(RULES[code] ?? { severity: 'info', title: code.replace(/_/g, ' '), recommendation: 'Revisar el detalle.' }),
    count: b.count, samples: b.messages.slice(0, SAMPLE_LIMIT),
  }))
  const push = (f: Finding) => { if (f.count > 0) out.push({ ...f, samples: f.samples.slice(0, SAMPLE_LIMIT) }) }
  const { parity } = r
  push({
    key: 'inventory:concepto_repetido', severity: 'decidir', title: 'Conceptos con código repetido', count: r.repeatedConcepts.length,
    samples: r.repeatedConcepts.map((c) => `${c.concept} (${c.names.join(' / ')}): ${c.movements} movimientos`),
    recommendation: 'Se usó el primero de cada código, como hace el sistema anterior; confirmar qué significa cada uno.', questionRef: 'INV 35',
  })
  push({
    key: 'inventory:existencia_distinta', severity: 'decidir', title: 'Productos cuya existencia no cuadra con sus movimientos (anterior / calculada)',
    count: parity.quantityDifferences.length, samples: parity.quantityDifferences.map(stock),
    recommendation: 'Vale la suma de los movimientos; contar esos productos y ajustar con una toma física.', questionRef: 'INV 37',
  })
  push({
    key: 'inventory:costo_distinto', severity: 'decidir', title: 'Productos cuyo costo promedio no cuadra (anterior / calculado)',
    count: parity.costDifferences.length, samples: parity.costDifferences.map(cost),
    recommendation: 'El sistema anterior vuelve a calcular el promedio al cerrar el mes; el contador decide cuál vale.', questionRef: 'INV 27',
  })
  push({
    key: 'inventory:valor_sin_existencia', severity: 'info', title: 'Productos sin existencia que conservan un valor', count: parity.residues.length,
    samples: parity.residues.map((x) => `${x.item}: ${x.value}`), recommendation: 'Casi siempre son centavos de redondeo; los montos grandes conviene revisarlos.',
  })
  for (const b of parity.balances) {
    push({
      key: `inventory:saldos_${b.table.toLowerCase()}`, severity: 'info', title: `Saldos de ${b.table} que no cuadran en su último mes (anterior / calculado)`,
      count: b.latestMismatches, samples: b.samples,
      recommendation: `De ${b.rowsCompared} saldos mensuales, ${b.quantityMismatches} difieren en existencia${b.valueMismatches === null ? '' : ` y ${b.valueMismatches} en valor`}. Son cifras guardadas que no se migran.`,
    })
  }
  return out
}
