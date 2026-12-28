import type { ScreenHelp } from './types'

const BOOK_TASKS = [{ title: 'Imprimir el libro', steps: ['Elija el mes en **Desde**.', 'Presione **Imprimir** (`F9`), o **PDF** o **Excel** para descargarlo.'] }]
const RANGE = { Desde: 'Primer mes del libro.', Hasta: 'Último mes. Déjelo igual al primero para ver un solo mes.' }

export const ivaReportesHelp: ScreenHelp[] = [
  {
    path: '/iva/cierre',
    summary: 'Cierra el mes para que nadie cambie los libros después de declararlos.',
    tasks: [
      { title: 'Cerrar un mes', steps: ['Revise los libros y genere los archivos.', 'Presione **Cerrar** en la fila del mes.'] },
      { title: 'Marcar un mes como presentado', steps: ['Con el mes cerrado, presione **Marcar presentado**.', 'Escriba el número de la declaración.'], note: 'Un mes presentado ya no se puede reabrir.' },
    ],
    tips: ['Reabrir un mes pide un motivo y queda en la bitácora.', 'Este cierre es solo de IVA; contabilidad e inventario cierran aparte.'],
  },
  {
    path: '/iva/configuracion',
    summary: 'Tasas, firmas de los libros, cuentas contables y códigos de ingreso de renta.',
    tasks: [
      { title: 'Cambiar una tasa', steps: ['Presione **Cambiar** en la fila.', 'Escriba el valor nuevo y desde qué fecha vale.', 'Presione **Guardar**.'], note: 'Los documentos anteriores a esa fecha conservan la tasa de antes.' },
      { title: 'Confirmar tasas y formatos', steps: ['Pida al contador que revise la lista.', 'Escriba su nombre, marque la casilla y presione **Confirmar**.'] },
    ],
    fields: {
      'Tipo de ingreso habitual en ventas': 'El que se informa en las ventas que no traen otro.',
      'Codificación de los archivos': 'Déjela en Windows. Cámbiela solo si Hacienda muestra mal las letras Ñ.',
      'Cuenta de IVA crédito fiscal': 'Se usa en el resumen del mes para comparar los libros con contabilidad.',
      'Cuenta de IVA débito fiscal': 'Se usa en el resumen del mes para comparar los libros con contabilidad.',
    },
  },
  {
    path: '/iva/reportes/libro-compras', summary: 'Libro de compras legal, con sus parciales de compras, gastos, excluidos y notas.', tasks: BOOK_TASKS,
    fields: { ...RANGE, Mostrar: 'Deja solo un grupo, por ejemplo las notas de crédito.' },
    tips: ['Delante del número: **C** compra, **G** gasto, **P** sin clasificar, **X** excluido, **D** nota de débito, **N** nota de crédito.'],
    related: ['/iva/compras', '/iva/clasificar'],
  },
  {
    path: '/iva/reportes/libro-contribuyentes', summary: 'Libro de ventas a contribuyentes, con el débito fiscal de consumidor final al pie.', tasks: BOOK_TASKS, fields: RANGE,
    related: ['/iva/ventas-contribuyentes'],
  },
  {
    path: '/iva/reportes/libro-consumidor-final', summary: 'Libro de ventas a consumidor final, resumido por día, con el cálculo del débito fiscal.', tasks: BOOK_TASKS, fields: RANGE,
    related: ['/iva/consumidor-final'],
  },
  {
    path: '/iva/reportes/resumen',
    summary: 'Débito, crédito, retenciones y percepciones del mes, para preparar la declaración.',
    tips: ['Es una guía: no incluye remanentes de meses anteriores ni proporcionalidad.', 'Si elige las cuentas de IVA en Configuración, compara los libros con contabilidad.'],
    related: ['/iva/reportes/archivos', '/iva/configuracion'],
  },
  {
    path: '/iva/reportes/renta-anual', summary: 'Renta retenida a cada persona, mes por mes, para los informes de renta.',
    tips: ['Incluye la renta retenida a sujetos excluidos.'], related: ['/iva/renta'],
  },
  {
    path: '/iva/reportes/archivos',
    summary: 'Genera los archivos que se suben con la declaración de IVA (F07).',
    tasks: [{ title: 'Generar un archivo', steps: ['Elija el mes.', 'Elija el archivo en la lista de la izquierda.', 'Corrija los errores en rojo.', 'Presione **Generar archivo**.'] }],
    tips: ['Los avisos en amarillo no impiden subir el archivo, pero conviene revisarlos.', 'Si un documento cambia después, la lista avisa que hay que generar el archivo otra vez.'],
    related: ['/iva/clasificar', '/iva/cierre'],
  },
]
