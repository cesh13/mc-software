import type { ScreenHelp } from './types'
import { analisisContableHelp } from './analisis-contable'
import { reportesContablesHelp } from './reportes-contables'

const INACTIVOS = 'Muestra también los registros desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.'

const pantallas: ScreenHelp[] = [
  {
    path: '/contabilidad/partidas',
    summary:
      'Aquí se registran las partidas contables del mes: se agregan, consultan, modifican, copian, anulan e imprimen. ' +
      'Se trabaja un mes a la vez, el **mes de trabajo**, y se ve una partida a la vez, como en el sistema anterior.',
    tasks: [
      {
        title: 'Agregar una partida',
        steps: [
          'Elija el mes y presione **Agregar** (`F2`).',
          'Elija el **Tipo** y complete la **Fecha** y el **Concepto**. `Enter` pasa al siguiente campo.',
          'En cada línea escriba la cuenta por código o por nombre, el detalle y el **Cargo** o el **Abono**.',
          '`Enter` al final de la última línea agrega otra. `Ctrl+Supr` quita la línea donde está.',
          'Cuando la **Diferencia** esté en cero, presione **Grabar** (`F10`).',
        ],
        note: 'Si la partida no cuadra, el sistema le ofrece guardarla como borrador para terminarla después.',
      },
      {
        title: 'Terminar un borrador',
        steps: [
          'Abra la partida. Los borradores llevan la etiqueta **Borrador**.',
          'Presione **Modificar** (`F4`), corrija los montos y grabe con `F10`.',
          'Si ya cuadraba, basta con presionar **Aplicar**, arriba a la derecha.',
        ],
      },
      {
        title: 'Buscar una partida',
        steps: [
          'Elija el mes y presione **Buscar** (`F3`).',
          'Escriba el número o parte del concepto. También puede filtrar por tipo.',
          'Elija con las flechas y abra con `Enter`, o con doble clic.',
        ],
        note: 'La búsqueda es dentro del mes de trabajo. Para ver las anuladas marque **Ver anuladas**. Si solo conoce el monto, use **Consultar montos**.',
      },
      {
        title: 'Copiar una partida a otro mes',
        steps: [
          'Abra la partida que quiere repetir y presione **Copiar** (`F6`).',
          'Elija el mes destino y la fecha.',
          'Se crea un borrador con las mismas líneas y el siguiente número. Revise los montos y grabe con `F10`.',
        ],
        note: 'Es útil para las partidas que se repiten cada mes, como alquileres o depreciación.',
      },
      {
        title: 'Adjuntar la factura o el recibo',
        steps: ['Abra la partida y baje hasta **Adjuntos**.', 'Presione **Adjuntar archivo** y elija uno o varios: PDF, fotos, Excel o Word, hasta 15 MB cada uno.', 'Para verlo después, haga clic en su nombre y se descarga.'],
      },
      {
        title: 'Anular una partida',
        steps: ['Abra la partida y presione **Anular** (`F8`).', 'Confirme. La partida deja de sumar en los saldos y conserva su número.'],
        note: 'No se borra: sigue visible en Buscar con **Ver anuladas** y su número no se vuelve a usar.',
      },
      {
        title: 'Imprimir una partida',
        steps: [
          'Abra la partida y presione **Imprimir** (`F9`). Se abre una vista previa.',
          'Elija el formato **Legal**, **Preliminar** o **½ carta**, y si incluye el concepto general.',
          'Presione **Imprimir** (`F9`) otra vez para mandarla a la impresora, o `Esc` para volver.',
        ],
      },
    ],
    fields: {
      Tipo: 'Clase de partida (ingreso, egreso, diario…). Cada tipo lleva su propia numeración. Se definen en **Tipos de partida**.',
      Número: 'Lo asigna el sistema: es el siguiente del tipo en ese mes. Con **editar** puede escribir otro; si ya está usado, se toma el siguiente libre.',
      Fecha: 'Escriba solo los números: 05032026 queda como 05/03/2026. Debe caer dentro del mes en que se graba la partida.',
      Concepto: 'Explicación general de la partida, hasta 120 caracteres. Al imprimir puede ocultarlo.',
      'Mes destino': 'Mes en el que se creará la copia. Debe estar abierto.',
      'Ver anuladas': 'Incluye en la lista las partidas anuladas, que aparecen tachadas.',
    },
    columns: {
      Cuenta: 'Solo acepta cuentas de detalle. Escriba el código o parte del nombre y elija de la lista.',
      'C. costo': 'Se habilita cuando la cuenta exige centro de costo.',
      Detalle: 'Explicación de esa línea. Siempre se imprime.',
      Cargo: 'Monto que se carga (debe). Una línea lleva cargo o abono, no los dos.',
      Abono: 'Monto que se abona (haber).',
    },
    buttons: {
      'Cambiar número': 'Le da otro número a la partida, dentro del mismo tipo y mes. Pide un motivo, que queda en la bitácora.',
      Aplicar: 'Convierte un borrador que cuadra en partida aplicada. Desde ese momento afecta saldos y reportes.',
    },
    tips: [
      'Un **borrador** no afecta saldos ni reportes, y el mes no se puede cerrar mientras haya borradores.',
      'En un mes cerrado solo se puede consultar e imprimir.',
      'Las partidas que genera otro módulo, por ejemplo Inventario, se anulan desde ese módulo, no aquí.',
    ],
    questions: [
      {
        q: '¿Por qué no puedo modificar una partida?',
        a: 'Puede estar anulada, pertenecer a un mes cerrado, venir de otro módulo o ser la partida del cierre anual. El motivo aparece junto a la barra de botones. También puede ser que su usuario no tenga el permiso.',
      },
      {
        q: '¿Por qué mi partida quedó con otro número?',
        a: 'Alguien grabó antes con ese número. El sistema toma el siguiente libre y se lo avisa.',
      },
    ],
    related: ['/contabilidad/tipos-partida', '/contabilidad/reportes/descuadradas', '/contabilidad/periodos'],
  },
  {
    path: '/contabilidad/catalogo',
    summary:
      'Es la lista de todas las cuentas contables de la empresa, ordenadas por niveles. Las cuentas en negrita agrupan a otras; ' +
      'las de **detalle** son las que reciben cargos y abonos.',
    tasks: [
      {
        title: 'Agregar una cuenta',
        steps: [
          'Elija en la lista la cuenta bajo la que irá la nueva y presione **Agregar** (`F2`).',
          'Complete el **Código** y el **Nombre**. El tipo se toma de la cuenta padre.',
          'Marque **Cuenta de detalle** si se usará en las partidas.',
          'Grabe con `F10`.',
        ],
      },
      {
        title: 'Buscar una cuenta',
        steps: ['Presione `F3` y escriba el código o parte del nombre.', 'Presione `Enter` para pasar a la lista y muévase con las flechas.'],
      },
      {
        title: 'Dejar de usar una cuenta',
        steps: ['Elija la cuenta y presione **Eliminar** (`F8`).', 'Confirme. La cuenta queda inactiva y no se ofrece en partidas nuevas.'],
        note: 'No se puede con cuentas que ya tienen movimientos ni con las que tienen subcuentas activas.',
      },
    ],
    fields: {
      Código: 'Código de la cuenta según su catálogo. Después de grabar solo se cambia con el botón **Cambiar código**.',
      Nombre: 'Nombre que aparece en las partidas y los reportes.',
      Tipo: 'Activo, Pasivo, Capital, Gastos, Ingresos, Cuentas de orden o Cuentas contra. Decide en qué estado financiero aparece. Las subcuentas lo toman de su cuenta padre.',
      'Agrupación de presupuesto': 'Opcional. Reúne cuentas de distintas ramas bajo un mismo grupo de presupuesto.',
      'Cuenta de detalle': 'Márquela si la cuenta recibirá cargos y abonos. Una cuenta de detalle no puede tener subcuentas.',
      'Requiere centro de costo': 'Obliga a elegir un centro de costo cada vez que se use la cuenta. Solo para cuentas de detalle.',
      'Mostrar inactivas': 'Muestra también las cuentas desactivadas. Elija una y use **Reactivar** para volver a usarla.',
    },
    buttons: {
      Agrupaciones: 'Abre la lista de agrupaciones de presupuesto para agregarlas, renombrarlas o desactivarlas.',
      'Cambiar código': 'Le da otro código a la cuenta elegida, y a sus subcuentas si lo indica. Pide un motivo. Las partidas y los saldos se conservan.',
      Reactivar: 'Aparece al elegir una cuenta inactiva. La vuelve a habilitar.',
    },
    tips: ['Si va a agregar varias cuentas, elija primero la cuenta padre: el código y el tipo se llenan a partir de ella.'],
    related: ['/contabilidad/reportes/revision-catalogo', '/contabilidad/centros-costo'],
  },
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
          'Consulte el resultado filtrando por centro en el **Balance de comprobación** o el **Libro mayor**.',
        ],
      },
    ],
    fields: {
      Código: 'Hasta 3 caracteres, por ejemplo ADM o V01.',
      Nombre: 'Nombre del área, sucursal o proyecto.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Un centro de costo que ya tiene movimientos no se puede desactivar.'],
    related: ['/contabilidad/catalogo', '/contabilidad/reportes/balance-comprobacion'],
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

export const contabilidadHelp: ScreenHelp[] = [...pantallas, ...reportesContablesHelp, ...analisisContableHelp]
