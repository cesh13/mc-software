import type { ScreenHelp } from './types'

export const reportesInventarioHelp: ScreenHelp[] = [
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
