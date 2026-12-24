import type { Finding, FindingSeverity } from '@accounting/shared'
import type { FixedAssetsImportReport, Issue } from './types.js'

type Rule = { severity: FindingSeverity; title: string; recommendation: string; questionRef?: string }

const RULES: Record<Issue, Rule> = {
  libro_mas_reciente: {
    severity: 'decidir', title: 'Contabilidad tiene depreciaciones que no están en Activo fijo',
    recommendation: 'La copia de Activo fijo es más antigua que la de Contabilidad. Pida una copia de la misma fecha antes de migrar de verdad; si se sigue con esta, esos meses se depreciarían otra vez.',
  },
  codigo_solo_en_libro: {
    severity: 'decidir', title: 'Activos que solo aparecen en las partidas de Contabilidad',
    recommendation: 'No tienen ficha en la copia. No se crean: vienen en una copia más reciente de Activo fijo.',
  },
  no_depreciable_con_lineas: {
    severity: 'decidir', title: 'Activos "no depreciables" que sí se han depreciado',
    recommendation: 'Se importan como no depreciables y conservan sus cuotas. Si deben seguir depreciándose, cambie el tipo antes de la primera depreciación.', questionRef: 'P13',
  },
  depreciado_de_mas: {
    severity: 'decidir', title: 'Activos depreciados por más de su valor',
    recommendation: 'Se importan sus cuotas tal cual y no vuelven a depreciarse. El contador decide si ajusta la diferencia.',
  },
  partida_con_lineas_manuales: {
    severity: 'info', title: 'Partidas de depreciación con líneas agregadas a mano', questionRef: 'P14',
    recommendation: 'Las líneas del módulo cuadran con la depreciación del mes. La partida se conserva como importada, con todas sus líneas.',
  },
  partida_distinta: {
    severity: 'decidir', title: 'Partidas que no cuadran con la depreciación del mes',
    recommendation: 'La partida queda como importada. Comparar ese mes con el contador.', questionRef: 'P14',
  },
  partida_no_encontrada: { severity: 'decidir', title: 'Depreciaciones sin partida en Contabilidad', recommendation: 'Se importan sin enlace; confirmar si la partida se borró o cambió de número.' },
  mes_con_varias_partidas: { severity: 'decidir', title: 'Meses con más de una partida de depreciación', recommendation: 'Se importa una sola depreciación por mes, sin enlazar su partida.' },
  acumulado_ficha_distinto: {
    severity: 'info', title: 'Depreciación acumulada de la ficha distinta a la suma de sus cuotas',
    recommendation: 'Error conocido del sistema anterior. Se usa la suma de las cuotas, como en sus reportes.',
  },
  cuenta_no_encontrada: { severity: 'decidir', title: 'Cuentas que no existen en el catálogo', recommendation: 'El activo queda sin esa cuenta; complétela antes de generar la depreciación.' },
  catalogo_no_encontrado: { severity: 'info', title: 'Clasificaciones, áreas, responsables o centros que no existen', recommendation: 'Se crean con un nombre provisional; el centro de costo contable queda vacío.' },
  proveedor_no_encontrado: { severity: 'info', title: 'Proveedores de activos sin tercero', recommendation: 'Se conserva el código anterior. Importe antes los clientes y proveedores.' },
  codigo_repetido: { severity: 'decidir', title: 'Códigos de activo repetidos', recommendation: 'Se conserva el primero; revisar los demás.' },
  sin_fecha_de_compra: { severity: 'decidir', title: 'Activos sin fecha de compra', recommendation: 'Se usa el primer mes depreciado; completar la fecha.' },
  sin_vida_util: { severity: 'decidir', title: 'Activos depreciables sin años de vida o sin valor a depreciar', recommendation: 'Se importan como no depreciables hasta completar la ficha.' },
  valor_invalido: { severity: 'decidir', title: 'Activos sin valor de compra', recommendation: 'Se importan en cero; completar el valor.' },
  cuota_distinta: { severity: 'info', title: 'Cuota mensual distinta a la calculada', recommendation: 'Se usa la calculada desde el valor a depreciar y los años.' },
  linea_sin_activo: { severity: 'decidir', title: 'Depreciaciones de activos que no tienen ficha', recommendation: 'No se importan; el total del mes no cuadrará con su partida.' },
  linea_repetida: { severity: 'decidir', title: 'Activos depreciados dos veces en el mismo mes', recommendation: 'Se importa una sola línea; revisar con el contador.' },
  tabla_faltante: { severity: 'info', title: 'Tablas de Activo fijo no encontradas', recommendation: 'Se importa sin ellas.' },
}

const SAMPLE_LIMIT = 500

export function fixedAssetsFindings(r: FixedAssetsImportReport): Finding[] {
  return (Object.keys(RULES) as Issue[]).filter((k) => r.issues[k].length > 0).map((k) => ({
    key: `fixed-assets:${k}`, ...RULES[k], count: r.issues[k].length, samples: r.issues[k].slice(0, SAMPLE_LIMIT),
  }))
}
