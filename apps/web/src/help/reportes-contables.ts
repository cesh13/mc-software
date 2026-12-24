import type { ScreenHelp } from './types'

const NIVEL = 'Hasta qué nivel del catálogo se muestra. Con 1 o 2 obtiene un resumen; con **Todos** llega a las cuentas de detalle.'
const CENTRO = 'Muestra solo los movimientos de ese centro de costo.'
const IMPRIMIR = 'Abre una vista previa. Desde ahí se manda a la impresora.'
const EXPORTAR = 'Descarga lo que está en pantalla. En Excel los montos quedan como números, listos para sumar.'
const APLICADAS = 'Solo cuentan las partidas aplicadas. Los borradores y las anuladas no suman.'

export const reportesContablesHelp: ScreenHelp[] = [
  {
    path: '/contabilidad/reportes/balance-comprobacion',
    summary: 'Muestra, para un mes, el saldo anterior, los cargos, los abonos y el saldo final de cada cuenta. Es el primer reporte que conviene revisar antes de cerrar el mes.',
    tasks: [
      {
        title: 'Revisar una cuenta que no cuadra',
        steps: ['Haga clic en la cuenta. Se abre su **Libro mayor** del mes.', 'Haga clic en el número de una partida para abrirla.'],
      },
    ],
    fields: {
      'Hasta nivel': NIVEL,
      'Centro de costo': CENTRO,
      'Solo cuentas con movimiento': 'Oculta las cuentas sin saldo anterior, cargos ni abonos.',
    },
    columns: {
      'Saldo anterior': 'Saldo al terminar el mes anterior.',
      Saldo: 'Saldo al terminar el mes elegido. En rojo cuando es contrario a lo normal para ese tipo de cuenta.',
    },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS, 'Si los cargos y abonos del mes no coinciden, aparece un aviso con un enlace a las partidas descuadradas.'],
    related: ['/contabilidad/reportes/mayor', '/contabilidad/reportes/descuadradas'],
  },
  {
    path: '/contabilidad/reportes/mayor',
    summary: 'Muestra todos los movimientos de una cuenta entre dos fechas, con el saldo después de cada uno.',
    tasks: [
      {
        title: 'Consultar los movimientos de una cuenta',
        steps: ['Escriba la cuenta por código o nombre y elija de la lista.', 'Ponga las fechas **Desde** y **Hasta**.', 'Haga clic en el número de una partida para abrirla.'],
      },
    ],
    fields: {
      Cuenta: 'Escriba el código o parte del nombre y elija de la lista. También acepta cuentas que agrupan a otras.',
      Desde: 'Primer día del reporte. Lo ocurrido antes se resume en el saldo anterior.',
      Hasta: 'Último día del reporte.',
      'Centro de costo': CENTRO,
    },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS],
    related: ['/contabilidad/reportes/balance-comprobacion', '/contabilidad/partidas'],
  },
  {
    path: '/contabilidad/reportes/diario',
    summary: 'Lista todas las partidas aplicadas del mes con sus líneas, una tras otra, y el total del mes.',
    tasks: [{ title: 'Imprimir el diario del mes', steps: ['Elija el mes.', 'Presione **Imprimir** y revise la vista previa.', 'Presione `F9` para imprimir.'] }],
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS],
    related: ['/contabilidad/partidas'],
  },
  {
    path: '/contabilidad/reportes/balance-general',
    summary: 'Muestra lo que la empresa tiene (activo), lo que debe (pasivo) y su capital al cierre de un mes. Al final dice si el balance cuadra.',
    tasks: [
      {
        title: 'Imprimir el balance con firmas',
        steps: [
          'Elija el mes y el nivel, y presione **Imprimir**.',
          'En la vista previa elija el formato **Cuenta** (activo junto a pasivo y capital) o **Reporte** (uno debajo del otro).',
          'Escriba los nombres y cargos de quienes firman, hasta tres. Quedan guardados para la próxima vez.',
          'Presione `F9` para imprimir.',
        ],
      },
    ],
    fields: {
      Saldos: '**Acumulados** muestra el saldo al final del mes. **Mensuales** muestra solo lo que se movió en ese mes.',
      'Hasta nivel': NIVEL,
    },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [
      APLICADAS,
      'Mientras no se haga el cierre anual, la utilidad del año aparece como **Resultado del ejercicio** para que el balance cuadre.',
    ],
    questions: [{ q: '¿Qué hago si el balance no cuadra?', a: 'Revise **Partidas descuadradas** y **Revisión del catálogo**. La diferencia exacta aparece al pie del balance.' }],
    related: ['/contabilidad/reportes/estado-resultados', '/contabilidad/reportes/descuadradas', '/contabilidad/reportes/revision-catalogo'],
  },
  {
    path: '/contabilidad/reportes/estado-resultados',
    summary: 'Muestra los ingresos, los gastos y la utilidad o pérdida entre dos meses. Al abrirlo va desde el inicio del ejercicio hasta el mes de trabajo.',
    tasks: [{ title: 'Ver el resultado de un solo mes', steps: ['Ponga el mismo mes en **Desde** y en **Hasta**.'] }],
    fields: { 'Hasta nivel': NIVEL },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS, 'La partida del cierre anual no se incluye, para que el año cerrado siga mostrando sus ingresos y gastos.'],
    related: ['/contabilidad/reportes/balance-general'],
  },
  {
    path: '/contabilidad/reportes/comparativos',
    summary: 'Pone un reporte de dos meses lado a lado y muestra cuánto cambió cada cuenta, en dólares y en porcentaje. Al abrirlo compara con el mismo mes del año anterior.',
    tasks: [
      {
        title: 'Comparar dos meses',
        steps: ['Elija el **Reporte**: balance de comprobación, balance general o estado de resultados.', 'Elija el **Mes** y, en **Comparar con**, el otro mes.', 'Revise las columnas **Variación** y **%**.'],
      },
    ],
    fields: {
      Reporte: 'Cuál de los tres reportes quiere comparar.',
      Mes: 'Mes principal. Va en la primera columna.',
      'Comparar con': 'Mes contra el que se compara. Va en la segunda columna.',
      Saldos: 'Solo en el balance general. **Acumulados** muestra el saldo al final del mes; **Mensuales**, lo que se movió en ese mes.',
      'Hasta nivel': NIVEL,
      'Centro de costo': CENTRO,
    },
    columns: { Variación: 'Primera columna menos segunda.', '%': 'Variación en porcentaje. Una raya indica que no había saldo con qué comparar.' },
    buttons: { Imprimir: IMPRIMIR },
    tips: [APLICADAS, 'En el estado de resultados cada columna va desde el inicio de su ejercicio hasta el mes elegido.'],
    related: ['/contabilidad/reportes/balance-general', '/contabilidad/reportes/estado-resultados'],
  },
  {
    path: '/contabilidad/reportes/saldos-centro-costo',
    summary: 'Muestra los saldos de las cuentas repartidos por centro de costo, con una columna para cada centro. Al final está el resultado de cada uno: ingresos menos gastos.',
    tasks: [
      { title: 'Ver cuánto gastó un área', steps: ['Elija el mes.', 'En **Centro de costo** elija el área.', 'Haga clic en una cuenta para ver sus movimientos en el libro mayor.'] },
    ],
    fields: {
      Saldos: '**Acumulados** suma hasta el final del mes. **Mensuales** muestra solo lo de ese mes.',
      'Centro de costo': 'Deje **Todos** para ver una columna por centro, o elija uno.',
      'Hasta nivel': NIVEL,
    },
    buttons: { Imprimir: IMPRIMIR },
    tips: [APLICADAS, 'Solo incluye movimientos con centro de costo. Por eso el total de una cuenta puede ser menor que en el balance de comprobación.'],
    related: ['/contabilidad/centros-costo', '/contabilidad/reportes/balance-comprobacion'],
  },
  {
    path: '/contabilidad/reportes/descuadradas',
    summary: 'Reúne las partidas pendientes de revisar: los borradores y las que vinieron del sistema anterior con diferencia entre cargos y abonos.',
    tasks: [
      {
        title: 'Corregir una partida pendiente',
        steps: ['Haga clic en el número de la partida para abrirla.', 'Presione **Modificar** (`F4`), corrija y grabe con `F10`.', 'Si es un borrador que ya cuadra, presione **Aplicar**.'],
      },
    ],
    fields: { 'Todos los meses': 'Desmárquelo para ver solo un mes.' },
    tips: ['Para cerrar un mes no debe quedar ningún borrador de ese mes.'],
    related: ['/contabilidad/periodos', '/contabilidad/partidas'],
  },
  {
    path: '/contabilidad/reportes/revision-catalogo',
    summary: 'Revisa que las cuentas estén bien ordenadas y lista las que tienen algún problema con su cuenta padre, su tipo o su nivel. No cambia nada.',
    tasks: [{ title: 'Corregir una observación', steps: ['Presione **Abrir** en la fila. Se muestra la cuenta en el catálogo.', 'Presione **Modificar** (`F4`), corrija y grabe.'] }],
    tips: ['Conviene revisarlo después de importar datos del sistema anterior.'],
    related: ['/contabilidad/catalogo'],
  },
]
