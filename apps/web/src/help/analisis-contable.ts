import type { ScreenHelp } from './types'

const NIVEL = 'Hasta qué nivel del catálogo se muestra. Con 1 o 2 obtiene un resumen; con **Todos** llega a las cuentas de detalle.'
const APLICADAS = 'Solo cuentan las partidas aplicadas. Los borradores y las anuladas no suman.'
const IMPRIMIR = 'Abre una vista previa. Desde ahí se manda a la impresora o se guarda como PDF.'
const EXPORTAR = 'Descarga lo que está en pantalla. En Excel los montos quedan como números, listos para sumar.'

// Search by amount, budget, imports, comparative reports and statement formats.
export const analisisContableHelp: ScreenHelp[] = [
  {
    path: '/contabilidad/consultar-montos',
    summary: 'Encuentra partidas de cualquier mes por su monto. Sirve cuando se conoce la cantidad, pero no el número ni la fecha.',
    tasks: [
      {
        title: 'Buscar una partida por su monto',
        steps: ['Escriba el **Monto** y presione `Enter`.', 'Haga clic en una fila para abrir la partida.'],
        note: 'Para buscar entre dos cantidades, escriba también **Hasta (opcional)**.',
      },
    ],
    fields: {
      Monto: 'Cantidad exacta que busca, con centavos.',
      'Hasta (opcional)': 'Si la escribe, se buscan todas las cantidades entre el monto y esta.',
      'Buscar en': '**Líneas de la partida** busca en cada cargo o abono. **Total de la partida** busca la suma de la partida completa.',
      Lado: 'Limita la búsqueda a los cargos o a los abonos.',
      'Incluir anuladas': 'Muestra también las partidas anuladas, que aparecen tachadas.',
    },
    related: ['/contabilidad/partidas', '/contabilidad/reportes/mayor'],
  },
  {
    path: '/contabilidad/presupuesto',
    summary: 'Guarda lo que se espera gastar e ingresar cada mes del año, por cuenta y, si se quiere, por centro de costo.',
    tasks: [
      {
        title: 'Agregar el presupuesto de una cuenta',
        steps: [
          'Elija el año y presione **Agregar** (`F2`).',
          'Elija la cuenta y, si lo usa, el centro de costo.',
          'Escriba el monto de cada mes. También puede escribir uno solo y usar **Es anual: repartir** o **Es mensual: repetir**.',
          'Grabe con `F10`.',
        ],
      },
      {
        title: 'Preparar el año a partir de otro',
        steps: ['Presione **Copiar de otro año**.', 'Elija si copia el presupuesto o lo real de ese año, y el porcentaje de aumento.', 'Revise los montos cuenta por cuenta.'],
      },
    ],
    fields: {
      'Centro de costo': 'Déjelo en **(toda la cuenta)** si el presupuesto no se reparte por centro.',
      'Llenar con un monto': 'Ayuda para no escribir los doce meses: reparte un total anual o repite un monto mensual.',
    },
    tips: ['**Eliminar** deja en cero el presupuesto de la cuenta. Los montos anteriores quedan en la bitácora.', 'El presupuesto no impide grabar partidas; solo sirve para comparar.'],
    related: ['/contabilidad/reportes/presupuesto', '/contabilidad/centros-costo'],
  },
  {
    path: '/contabilidad/importar',
    summary: 'Carga partidas o cuentas del catálogo desde un archivo CSV o desde filas copiadas de Excel, para no digitarlas una por una.',
    tasks: [
      {
        title: 'Importar un archivo',
        steps: [
          'Elija **Qué importa** y presione **Descargar ejemplo** para ver el orden de las columnas.',
          'Prepare sus datos en Excel en ese orden y guárdelos como CSV.',
          'Elija el archivo, o copie las filas en Excel y péguelas en el cuadro.',
          'Presione **Revisar**. Todavía no se graba nada.',
          'Si hay problemas, corrija las filas que se indican y revise de nuevo.',
          'Cuando todo esté correcto, presione **Importar**.',
        ],
        note: 'Se graba todo o nada: si una sola fila tiene problemas, no entra ninguna.',
      },
    ],
    fields: {
      'Qué importa': '**Partidas** graba partidas contables. **Catálogo de cuentas** agrega cuentas.',
      'Si la cuenta ya existe': 'Qué hacer con las cuentas del archivo que ya están en el catálogo. Nunca se cambia su tipo ni su cuenta padre.',
      'Deducir la cuenta padre por el código': 'Úselo cuando su archivo no trae la cuenta padre: a 110101 le asigna 1101, si existe.',
      'Si una partida no cuadra': 'Puede detener la importación o guardar esa partida como borrador para corregirla después.',
      'Archivo CSV': 'Archivo separado por punto y coma, coma o tabulador. El encabezado es opcional.',
    },
    tips: [
      'Las filas con el mismo tipo, mes y número forman una partida. Si deja el número vacío, se agrupan por tipo, fecha y concepto, y el sistema asigna el número.',
      'No se puede importar en un mes cerrado, ni con un número de partida que ya existe en ese mes.',
      'Las cuentas y los centros de costo deben existir antes de importar partidas.',
      'Escriba las fechas como dd/mm/aaaa.',
    ],
    related: ['/contabilidad/partidas', '/contabilidad/catalogo'],
  },
  {
    path: '/contabilidad/reportes/formatos-resultados',
    summary: 'Define cómo se presenta el estado de resultados: qué renglones lleva, en qué orden y qué cuentas suma cada uno. Puede tener varios formatos.',
    tasks: [
      {
        title: 'Crear un formato',
        steps: [
          'Presione **Agregar** (`F2`), escriba el nombre y elija el modelo: comercial, industrial o a la medida.',
          'Elija un renglón de la izquierda y, a la derecha, agregue las cuentas que le corresponden.',
          'Repita con los demás renglones. Los que no use puede quitarlos.',
          'Grabe con `F10`.',
        ],
        note: 'Puede elegir una cuenta que agrupa a otras: se incluyen todas las que tiene debajo, también las que agregue después.',
      },
      {
        title: 'Comprobar que el formato está completo',
        steps: [
          'Abra **Estado de resultados** y elija el formato.',
          'Si el resultado no coincide con la contabilidad, aparece un aviso con las cuentas que faltan o se repiten.',
        ],
      },
    ],
    fields: {
      'Nombre del formato': 'Aparece como título del reporte.',
      Modelo: 'Renglones con los que empieza el formato. Después puede cambiarlos todos.',
      'Porcentajes sobre': 'Renglón que vale 100 %. Normalmente son las ventas netas.',
      'Texto del renglón': 'Lo que se lee en el reporte.',
      'Toma de las cuentas': 'Para ingresos y gastos use el movimiento del período. Los saldos al inicio y al final son para los inventarios.',
    },
    buttons: {
      '+ Total': 'Agrega un renglón que suma o resta los de arriba. El último total del formato es la utilidad.',
      '+ Título': 'Agrega un texto sin monto para separar secciones.',
    },
    tips: ['Junto a cada cuenta puede indicar si suma o resta, y qué porcentaje va en ese renglón si se reparte entre varios.', 'Cambiar un formato no cambia ninguna partida ni saldo.'],
    related: ['/contabilidad/reportes/estado-resultados'],
  },
  {
    path: '/contabilidad/reportes/comparativos',
    summary: 'Pone lado a lado dos meses del balance de comprobación, del balance general o del estado de resultados, con la diferencia en dinero y en porcentaje.',
    tasks: [{ title: 'Comparar con el año anterior', steps: ['Elija el **Reporte** y el **Mes**.', 'En **Comparar con** ya viene el mismo mes del año anterior. Cámbielo si necesita otro.'] }],
    fields: {
      'Comparar con': 'Mes contra el que se compara.',
      Saldos: '**Acumulados** usa el saldo al final de cada mes. **Mensuales** usa solo lo que se movió en cada mes.',
      'Hasta nivel': NIVEL,
    },
    columns: { Variación: 'Mes elegido menos el mes con que se compara.', '%': 'Variación en porcentaje. Una raya indica que antes no había saldo.' },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS],
    related: ['/contabilidad/reportes/balance-general', '/contabilidad/reportes/estado-resultados'],
  },
  {
    path: '/contabilidad/reportes/saldos-centro-costo',
    summary: 'Muestra los saldos de cada cuenta repartidos por centro de costo, uno por columna, y el resultado de cada centro.',
    tasks: [{ title: 'Ver el detalle de un saldo', steps: ['Elija un **Centro de costo**, si quiere ver uno solo.', 'Haga clic en la cuenta. Se abre su **Libro mayor**.'] }],
    fields: {
      Saldos: '**Acumulados** muestra el saldo al final del mes. **Mensuales** muestra solo lo que se movió en ese mes.',
      'Hasta nivel': NIVEL,
    },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS, 'Solo incluye movimientos con centro de costo, por eso una cuenta que agrupa a otras puede mostrar menos que en el balance de comprobación.'],
    related: ['/contabilidad/centros-costo', '/contabilidad/reportes/balance-comprobacion'],
  },
  {
    path: '/contabilidad/reportes/presupuesto',
    summary: 'Compara lo presupuestado con lo que realmente se gastó e ingresó entre dos meses del mismo año.',
    fields: {
      'Ver por': '**Agrupaciones de presupuesto** reúne cuentas de distintas ramas, según las agrupaciones del catálogo.',
      'Solo con presupuesto': 'Oculta las cuentas que no tienen presupuesto en el año.',
      'Hasta nivel': NIVEL,
    },
    columns: {
      Variación: 'Real menos presupuesto. En rojo cuando se gastó de más o se ingresó de menos.',
      Ejecutado: 'Qué porcentaje del presupuesto se ha usado.',
      'Presup. del año': 'Presupuesto de todo el año, no solo de los meses elegidos.',
    },
    buttons: { Imprimir: IMPRIMIR, 'PDF y Excel': EXPORTAR },
    tips: [APLICADAS],
    related: ['/contabilidad/presupuesto', '/contabilidad/catalogo'],
  },
]
