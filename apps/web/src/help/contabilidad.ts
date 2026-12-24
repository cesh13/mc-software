import type { ScreenHelp } from './types'
import { contabilidadCierresHelp } from './contabilidad-cierres'
import { reportesContablesHelp } from './reportes-contables'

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
        note: 'La búsqueda es dentro del mes de trabajo. Para ver las anuladas marque **Ver anuladas**. Si solo recuerda el monto, use **Consultar montos**.',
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
        title: 'Cambiar el número de una partida',
        steps: ['Abra la partida y presione **Cambiar número**.', 'Escriba el número nuevo y el motivo.', 'Presione **Cambiar**.'],
        note: 'El número debe estar libre en ese mes y tipo. Los de partidas anuladas no se vuelven a usar. El cambio queda en la bitácora.',
      },
      {
        title: 'Adjuntar el comprobante a una partida',
        steps: ['Abra la partida ya grabada.', 'Al pie, en **Adjuntos**, presione **Adjuntar archivo** y elija uno o varios archivos.', 'Para verlo después, haga clic en su nombre: se descarga.'],
        note: 'Acepta PDF, imágenes, Excel, Word y otros, de hasta 15 MB cada uno.',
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
      'Cambiar número': 'Corrige el número de la partida y pide el motivo.',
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
    related: ['/contabilidad/consultar-montos', '/contabilidad/tipos-partida', '/contabilidad/reportes/descuadradas', '/contabilidad/periodos'],
  },
  {
    path: '/contabilidad/consultar-montos',
    summary: 'Encuentra partidas por su monto, en cualquier mes. Sirve cuando sabe cuánto fue pero no recuerda la fecha ni el número.',
    tasks: [
      {
        title: 'Encontrar una partida por su monto',
        steps: ['Escriba el **Monto** y presione `Enter` o **Buscar**.', 'Haga clic en una fila para abrir la partida.'],
        note: 'Si salen muchos resultados, ponga fechas o una cuenta.',
      },
      {
        title: 'Buscar entre dos montos',
        steps: ['Escriba el menor en **Monto** y el mayor en **Hasta (opcional)**.', 'Presione **Buscar**.'],
      },
    ],
    fields: {
      Monto: 'Monto que busca, con centavos.',
      'Hasta (opcional)': 'Llénelo para buscar entre dos montos. Vacío busca el monto exacto.',
      'Buscar en': '**Líneas de la partida** busca en cada cargo y abono. **Total de la partida** busca en la suma de los cargos o de los abonos.',
      Lado: 'Busca en los cargos, en los abonos o en ambos.',
      Desde: 'Opcional. No muestra partidas anteriores a esta fecha.',
      Hasta: 'Opcional. No muestra partidas posteriores a esta fecha.',
      'Incluir anuladas': 'Muestra también las partidas anuladas, que aparecen tachadas.',
    },
    tips: ['También aparecen los borradores. La columna **Estado** lo indica.', 'Se muestran como máximo 500 resultados.'],
    related: ['/contabilidad/partidas', '/contabilidad/reportes/mayor'],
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
      {
        title: 'Cambiar el código de una cuenta',
        steps: [
          'Elija la cuenta y presione **Cambiar código**.',
          'Escriba el código nuevo y el motivo.',
          'Si la cuenta agrupa a otras, deje marcada la casilla para cambiar también las que empiezan con ese código.',
          'Presione **Cambiar**.',
        ],
        note: 'Los movimientos se conservan. El código nuevo se verá también en los reportes de meses anteriores.',
      },
    ],
    fields: {
      Código: 'Código de la cuenta según su catálogo. Para corregirlo después use **Cambiar código**.',
      Nombre: 'Nombre que aparece en las partidas y los reportes.',
      Tipo: 'Activo, Pasivo, Capital, Gastos, Ingresos, Cuentas de orden o Cuentas contra. Decide en qué estado financiero aparece. Las subcuentas lo toman de su cuenta padre.',
      'Agrupación de presupuesto': 'Opcional. Reúne cuentas de distintas ramas bajo un mismo grupo de presupuesto.',
      'Cuenta de detalle': 'Márquela si la cuenta recibirá cargos y abonos. Una cuenta de detalle no puede tener subcuentas.',
      'Requiere centro de costo': 'Obliga a elegir un centro de costo cada vez que se use la cuenta. Solo para cuentas de detalle.',
      'Mostrar inactivas': 'Muestra también las cuentas desactivadas. Elija una y use **Reactivar** para volver a usarla.',
    },
    buttons: {
      Agrupaciones: 'Abre la lista de agrupaciones de presupuesto para agregarlas, renombrarlas o desactivarlas.',
      'Cambiar código': 'Corrige el código de la cuenta elegida sin perder sus movimientos. Pide el motivo.',
      Reactivar: 'Aparece al elegir una cuenta inactiva. La vuelve a habilitar.',
    },
    tips: ['Si va a agregar varias cuentas, elija primero la cuenta padre: el código y el tipo se llenan a partir de ella.'],
    related: ['/contabilidad/reportes/revision-catalogo', '/contabilidad/centros-costo'],
  },
]

export const contabilidadHelp: ScreenHelp[] = [...pantallas, ...contabilidadCierresHelp, ...reportesContablesHelp]
