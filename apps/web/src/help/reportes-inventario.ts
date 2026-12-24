import type { ScreenHelp } from './types'

export const reportesInventarioHelp: ScreenHelp[] = [
  {
    path: '/inventario/reportes/existencias',
    summary: 'Muestra cuánto hay de cada producto en cada bodega, a la fecha que elija.',
    fields: {
      Al: 'Muestra la existencia como estaba al final de ese día.',
      Bodega: 'Deje **Todas** o elija una.',
      Grupo: 'Deje **Todos** o elija una familia.',
      'Por lote': 'Separa la existencia por número de lote y muestra su vencimiento.',
      'Incluir sin existencia': 'Agrega los productos que están en cero.',
    },
    tips: ['En rojo aparecen los productos que están por debajo de su existencia mínima.'],
    related: ['/inventario/reportes/kardex', '/inventario/productos'],
  },
  {
    path: '/inventario/reportes/kardex',
    summary: 'La historia de un producto: cada entrada y salida entre dos fechas, con el saldo después de cada una.',
    tasks: [{ title: 'Consultar un producto', steps: ['Escriba el código o elíjalo de la lista.', 'Ajuste las fechas y, si quiere, la bodega.'] }],
    fields: {
      Producto: 'Escriba el código, o parte del nombre para ver las opciones.',
      Desde: 'Primer día. Lo anterior se resume en el saldo inicial.',
      Hasta: 'Último día del reporte.',
      Bodega: 'Deje **Todas** para ver el movimiento de toda la empresa.',
    },
    columns: {
      'Costo unit.': 'Costo de una unidad en ese movimiento. No cambia después de grabado.',
      Debe: 'Valor que entró.',
      Haber: 'Valor que salió.',
    },
    tips: ['Las anulaciones aparecen en cursiva, como un movimiento contrario.', 'Las columnas de costo solo las ve quien tiene permiso para ver costos.'],
    related: ['/inventario/reportes/existencias', '/inventario/movimientos'],
  },
  {
    path: '/inventario/reportes/valorizacion',
    summary: 'Muestra cuánto vale el inventario a una fecha, producto por producto, y lo compara con el saldo de las cuentas contables.',
    fields: { Al: 'Fecha a la que se valúa el inventario.', Grupo: 'Elija una familia. Para comparar con la contabilidad deje **Todos**.' },
    columns: {
      'Costo promedio': 'Valor total entre la existencia.',
      'Saldo contable': 'Saldo de la cuenta en Contabilidad a esa fecha.',
      Diferencia: 'Inventario menos saldo contable. Lo normal es cero.',
    },
    questions: [
      { q: '¿Por qué hay diferencia con la contabilidad?', a: 'Suele ser por partidas hechas a mano en la cuenta de inventario, movimientos grabados sin contabilizar o productos que cambiaron de cuenta.' },
    ],
    tips: ['Solo la ve quien tiene permiso para ver costos.'],
    related: ['/inventario/cierre', '/contabilidad/reportes/mayor'],
  },
  {
    path: '/inventario/reportes/kardex-resumido',
    summary: 'Resume lo que se movió entre dos fechas: cuánto había, cuánto entró, cuánto salió y cuánto quedó de cada producto. Arriba lo suma por tipo de movimiento.',
    tasks: [
      {
        title: 'Revisar lo que se movió en el mes',
        steps: ['Ajuste las fechas. Al abrir aparece el mes de trabajo.', 'Revise los totales por tipo de movimiento.', 'Baje a la lista de productos para ver el detalle.'],
        note: 'Para ver cada movimiento de un producto use el **Kárdex**.',
      },
    ],
    fields: {
      Desde: 'Primer día. Lo anterior forma la columna **Inicial**.',
      Hasta: 'Último día del reporte.',
      Bodega: 'Deje **Todas** para ver el movimiento de toda la empresa, o elija una.',
      Grupo: 'Deje **Todos** o elija una familia.',
    },
    columns: {
      Inicial: 'Existencia al empezar el primer día.',
      Entradas: 'Cantidad que entró entre las fechas.',
      Salidas: 'Cantidad que salió entre las fechas.',
      Final: 'Inicial más entradas menos salidas.',
      Debe: 'Valor de lo que entró.',
      Haber: 'Valor de lo que salió.',
    },
    tips: [
      'Con todas las bodegas, las transferencias no cuentan como entrada ni salida del producto, porque la mercadería sigue en la empresa. Con una sola bodega sí cuentan.',
      'Un movimiento anulado se resta de su lado. Si se anuló en otro mes, ese mes puede mostrar una cantidad negativa.',
      'Los valores solo los ve quien tiene permiso para ver costos.',
    ],
    related: ['/inventario/reportes/kardex', '/inventario/reportes/valorizacion'],
  },
  {
    path: '/inventario/reportes/advertencias',
    summary: 'Avisa qué productos necesitan atención: por debajo del mínimo, por encima del máximo, en cero, en negativo o sin salidas recientes.',
    tasks: [
      {
        title: 'Preparar una compra',
        steps: ['En **Mostrar** elija **Abajo del mínimo**.', 'Vea en **Por reponer** cuánto falta de cada producto.', 'Imprima con `F9` o exporte a Excel.'],
        note: 'El mínimo y el máximo se escriben en **Productos**. Un producto sin mínimo no aparece aquí.',
      },
    ],
    fields: {
      Mostrar: 'Condición que se busca. Elija una a la vez.',
      'Días sin salidas': 'Aparecen los productos con existencia que no han tenido salidas en esos días.',
      Al: 'Usa la existencia como estaba al final de ese día.',
      Grupo: 'Deje **Todos** o elija una familia.',
    },
    columns: {
      Existencia: 'Suma de todas las bodegas.',
      'Por reponer': 'Lo que falta para llegar al máximo, o al mínimo si el producto no tiene máximo.',
      'Última entrada': 'Fecha de la última entrada. No cuenta transferencias ni anulados.',
      'Última salida': 'Fecha de la última salida. No cuenta transferencias ni anulados.',
    },
    related: ['/inventario/productos', '/inventario/reportes/existencias'],
  },
  {
    path: '/inventario/reportes/vencimientos',
    summary: 'Muestra los lotes con existencia que ya vencieron o están por vencer, empezando por el más próximo.',
    fields: {
      'Vence en': 'Plazo que se revisa. Los que ya vencieron siempre aparecen.',
      Al: 'Día desde el que se cuenta el plazo.',
      Bodega: 'Deje **Todas** o elija una.',
      Grupo: 'Deje **Todos** o elija una familia.',
    },
    columns: { Estado: 'Días que faltan para vencer, o que han pasado desde que venció.' },
    tips: ['En rojo aparecen los lotes ya vencidos.', 'Solo aparecen productos que manejan lotes y cuya entrada se grabó con fecha de vencimiento.'],
    related: ['/inventario/reportes/existencias', '/inventario/productos'],
  },
]
