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
]
