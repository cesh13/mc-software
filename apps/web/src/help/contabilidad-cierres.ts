import type { ScreenHelp } from './types'

const INACTIVOS = 'Muestra también los registros desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.'

// Entry types, cost centers and the month and year closings.
export const contabilidadCierresHelp: ScreenHelp[] = [
  {
    path: '/contabilidad/tipos-partida',
    summary: 'Define las clases de partida que usa la empresa, por ejemplo Ingreso, Egreso o Diario. Cada tipo lleva su propia numeración, que empieza de nuevo cada mes.',
    tasks: [
      {
        title: 'Agregar un tipo de partida',
        steps: ['Presione **Agregar** (`F2`).', 'Escriba un código de 2 caracteres y el nombre.', 'Grabe con `F10`.'],
      },
      {
        title: 'Modificar un tipo de partida',
        steps: ['Elija el tipo en la lista y presione **Modificar** (`F4`), `Enter` o doble clic.', 'Cambie los datos y grabe con `F10`.'],
      },
    ],
    fields: {
      Código: 'Dos letras o números, por ejemplo PD. Aparece delante del número de la partida: PD-000012.',
      Nombre: 'Nombre del tipo, hasta 25 caracteres.',
      'Ancho del número': 'Cantidad de dígitos del número. Con 6, la partida 12 se muestra como 000012.',
      'Usa bancos': 'Identifica los tipos que se usan para operaciones de bancos.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['**Eliminar** no borra el tipo: lo desactiva para que no se use en partidas nuevas.'],
    related: ['/contabilidad/partidas'],
  },
  {
    path: '/contabilidad/centros-costo',
    summary: 'Los centros de costo permiten saber a qué área, sucursal o proyecto pertenece cada gasto o ingreso.',
    tasks: [
      {
        title: 'Empezar a usar centros de costo',
        steps: [
          'Agregue aquí cada centro con **Agregar** (`F2`).',
          'En el **Catálogo de cuentas**, marque **Requiere centro de costo** en las cuentas que quiera repartir.',
          'Al usar esas cuentas en una partida, el sistema pedirá el centro de costo.',
          'Consulte el resultado en **Saldos por centro de costo**, o filtre por centro en el **Balance de comprobación** o el **Libro mayor**.',
        ],
      },
    ],
    fields: {
      Código: 'Hasta 3 caracteres, por ejemplo ADM o V01.',
      Nombre: 'Nombre del área, sucursal o proyecto.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Un centro de costo que ya tiene movimientos no se puede desactivar.'],
    related: ['/contabilidad/catalogo', '/contabilidad/reportes/saldos-centro-costo'],
  },
  {
    path: '/contabilidad/periodos',
    summary: 'Cierra los meses ya revisados para que nadie cambie sus partidas, y los vuelve a abrir si hace falta corregir.',
    tasks: [
      {
        title: 'Cerrar un mes',
        steps: [
          'Revise que la columna **Borradores** del mes esté en cero.',
          'Presione **Cerrar mes** en la fila del mes y confirme.',
        ],
        note: 'Si hay borradores, el sistema no deja cerrar y le ofrece un enlace para verlos.',
      },
      {
        title: 'Abrir un mes cerrado',
        steps: ['Presione **Abrir mes** en la fila del mes.', 'Escriba el motivo. Es obligatorio y queda en la bitácora con su nombre.', 'Haga la corrección y vuelva a cerrar el mes.'],
      },
    ],
    columns: {
      'Partidas aplicadas': 'Partidas que cuadran y suman en los saldos.',
      Borradores: 'Partidas sin terminar. Deben aplicarse o anularse antes de cerrar.',
      Anuladas: 'Partidas anuladas del mes. No impiden el cierre.',
    },
    tips: ['Este cierre es solo de Contabilidad. El inventario tiene su propio cierre de mes.'],
    related: ['/contabilidad/reportes/descuadradas', '/contabilidad/cierre-anual', '/inventario/cierre'],
  },
  {
    path: '/contabilidad/cierre-anual',
    summary: 'Prepara la partida de cierre del ejercicio: deja en cero las cuentas de ingresos y gastos y lleva la diferencia a la cuenta de utilidad o pérdida.',
    tasks: [
      {
        title: 'Hacer el cierre anual',
        steps: [
          'Revise que todas las partidas del año estén aplicadas y que el último mes del ejercicio siga abierto.',
          'Escriba el año, elija el tipo de partida y la cuenta de utilidad o pérdida.',
          'Presione **Vista previa** y revise las líneas y el resultado. Todavía no se graba nada.',
          'Si está bien, presione **Aplicar cierre** y confirme.',
          'Cierre el último mes en **Cierre de mes**.',
        ],
      },
      {
        title: 'Corregir un cierre ya hecho',
        steps: ['Abra la partida de cierre en **Elaboración de partidas** y anúlela.', 'Haga las correcciones.', 'Vuelva a esta pantalla y genere el cierre otra vez.'],
        note: 'Solo un supervisor o el propietario puede anular la partida de cierre.',
      },
    ],
    fields: {
      'Año fiscal': 'Año del ejercicio que va a cerrar. Debajo se muestran los meses que abarca.',
      'Tipo de partida': 'Tipo con el que se grabará la partida de cierre.',
      'Cuenta de utilidad o pérdida': 'Cuenta de detalle que recibe el resultado del año. No puede ser de ingresos ni de gastos.',
      Fecha: 'Fecha de la partida de cierre. Se propone el último día del ejercicio.',
    },
    tips: ['Cada ejercicio puede tener una sola partida de cierre.', 'El estado de resultados no toma en cuenta la partida de cierre, así que sigue mostrando los ingresos y gastos del año.'],
    related: ['/contabilidad/periodos', '/contabilidad/reportes/estado-resultados'],
  },
]
