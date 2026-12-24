import type { ScreenHelp } from './types'

const INACTIVOS = 'Muestra también los registros desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.'
const DESACTIVA = '**Eliminar** no borra: desactiva el registro para que no se use en movimientos nuevos.'

export const inventarioHelp: ScreenHelp[] = [
  {
    path: '/inventario/movimientos',
    summary:
      'Aquí se registra todo lo que entra, sale o cambia de bodega. Al grabar un movimiento se actualizan de una vez la existencia y el costo, y ' +
      'se crea la partida contable si la empresa contabiliza el inventario.',
    tasks: [
      {
        title: 'Registrar una compra o entrada',
        steps: [
          'Presione **Agregar** (`F2`) y elija un tipo de movimiento de entrada.',
          'Ponga la fecha, la bodega y, si es compra, el proveedor y su documento.',
          'En cada línea escriba el código del producto, la cantidad y el costo unitario. Se abre sola una línea nueva.',
          'Si el producto maneja lotes, escriba el lote y su vencimiento.',
          'Presione **Grabar** (`F10`).',
        ],
      },
      {
        title: 'Registrar una salida',
        steps: [
          'Presione **Agregar** (`F2`) y elija un tipo de movimiento de salida.',
          'Elija la bodega. La columna **Existencia** muestra cuánto hay de cada producto.',
          'Escriba los productos y las cantidades, y grabe con `F10`.',
        ],
        note: 'El costo no se escribe: la salida se valúa al costo promedio del producto en ese momento.',
      },
      {
        title: 'Pasar productos de una bodega a otra',
        steps: ['Presione **Agregar** y elija un tipo de movimiento de transferencia.', 'Elija la bodega de origen y la de destino.', 'Escriba los productos y grabe con `F10`.'],
        note: 'Una transferencia no cambia el costo ni genera partida contable.',
      },
      {
        title: 'Corregir un movimiento equivocado',
        steps: ['Abra el movimiento desde la lista.', 'Presione **Anular** (`F8`) y escriba el motivo.', 'Registre el movimiento correcto con **Agregar**.'],
        note: 'Los movimientos no se modifican después de grabados, para que siempre quede el rastro de lo que pasó.',
      },
    ],
    fields: {
      Mes: 'Mes de trabajo. Al cambiarlo aquí cambia también en Contabilidad.',
      Tipo: 'Muestra solo los movimientos de ese tipo.',
      'Tipo de movimiento': 'Dice si es entrada, salida o transferencia y con qué cuenta se contabiliza. Se definen en **Tipos de movimiento**.',
      Fecha: 'Fecha en que ocurrió el movimiento. Su mes de inventario debe estar abierto.',
      Bodega: 'Bodega donde entran o de donde salen los productos.',
      'Bodega de origen': 'Bodega de donde salen los productos.',
      'Bodega de destino': 'Bodega que recibe los productos.',
      'Documento del proveedor': 'Número del comprobante o factura del proveedor.',
      Referencia: 'Número de documento, orden o cualquier dato que ayude a encontrarlo después.',
      Proveedor: 'Opcional. Escriba parte del nombre y elija de la lista. Se registran en **Clientes y proveedores**.',
      'Permitir grabar aunque no haya existencia suficiente': 'Deja la existencia en negativo. Úselo solo si la entrada está pendiente de registrar.',
      Motivo: 'Por qué se anula. Queda guardado en el movimiento.',
    },
    columns: {
      Existencia: 'Cantidad en la bodega elegida, o la del lote si ya escribió uno.',
      'Costo unitario': 'Solo en entradas. Es el costo de una unidad.',
      Lote: 'Se habilita solo si el producto maneja lotes.',
    },
    tips: [
      'El número lo asigna el sistema, seguido por tipo de movimiento.',
      'Si anula un movimiento de un mes ya cerrado, el reverso queda con la fecha de hoy y el mes cerrado no cambia.',
    ],
    questions: [
      { q: 'Dice "Existencia insuficiente". ¿Qué hago?', a: 'Revise que la bodega sea la correcta y que no falte registrar una entrada. El mensaje dice cuánto hay y cuánto se necesita.' },
      { q: 'Dice que falta una cuenta. ¿Por qué?', a: 'La empresa contabiliza el inventario y el grupo, el producto o el tipo de movimiento no tiene su cuenta contable. Complétela en **Grupos** o en **Tipos de movimiento**.' },
    ],
    related: ['/inventario/tipos-movimiento', '/inventario/reportes/kardex', '/inventario/reportes/existencias'],
  },
  {
    path: '/inventario/toma-fisica',
    summary: 'Compara lo que hay de verdad en la bodega con lo que dice el sistema, y al aprobarla crea los ajustes por sobrantes y faltantes.',
    tasks: [
      {
        title: 'Hacer una toma física',
        steps: [
          'Presione **Agregar** (`F2`), elija la bodega, la fecha y, si quiere, un solo grupo.',
          'Presione **Imprimir** (`F9`) para llevar la lista a la bodega.',
          'Escriba en **Contado** lo que encontró. `Enter` baja a la siguiente línea.',
          'Grabe con `F10` las veces que necesite. Puede seguir otro día.',
          'Revise las diferencias y presione **Aprobar y ajustar**.',
        ],
      },
      {
        title: 'Contar un producto que no está en la lista',
        steps: ['Al pie de la lista escriba el código y la cantidad contada.', 'Presione **Agregar línea**.'],
      },
    ],
    fields: {
      Bodega: 'Bodega que se va a contar.',
      'Fecha del conteo': 'Se compara con la existencia al final de ese día, y el ajuste queda con esa fecha.',
      Grupo: 'Elija uno para contar solo esos productos.',
      'Incluir productos sin existencia en la bodega': 'Agrega a la lista los productos que según el sistema están en cero.',
      'Ocultar existencia y diferencia (conteo a ciegas)': 'Esconde lo que dice el sistema, en pantalla y en la impresión, para que quien cuenta no se guíe por esa cifra.',
      'Agregar producto': 'Código de un producto encontrado que no aparece en la lista.',
      Contado: 'Cantidad que encontró. Si no hay nada escriba 0; vacío significa que no se contó.',
    },
    columns: {
      Existencia: 'Lo que dice el sistema a la fecha del conteo.',
      Diferencia: 'Contado menos existencia. En rojo si falta producto.',
    },
    buttons: {
      'Aprobar y ajustar': 'Crea una entrada por los sobrantes y una salida por los faltantes. Después ya no se puede cambiar el conteo.',
      Descartar: 'Cancela la toma física sin tocar las existencias.',
    },
    tips: [
      'Las líneas sin contar no se ajustan.',
      'Antes de aprobar por primera vez, elija los tipos de movimiento para sobrantes y faltantes en **Configuración** de Inventario.',
    ],
    related: ['/inventario/configuracion', '/inventario/reportes/existencias'],
  },
  {
    path: '/inventario/productos',
    summary: 'El catálogo de productos y servicios. Aquí no se escriben existencias ni costos: salen de los movimientos.',
    tasks: [
      {
        title: 'Agregar un producto',
        steps: ['Presione **Agregar** (`F2`).', 'Escriba el código, la unidad y la descripción, y elija el grupo.', 'Marque si maneja lotes o si es servicio.', 'Grabe con `F10`.'],
        note: 'Para cargar muchos productos a la vez use **Importar**.',
      },
    ],
    fields: {
      Código: 'Código del producto, hasta 20 caracteres. No se puede repetir.',
      'Unidad de medida': 'En qué se cuenta: UNIDAD, CAJA, LIBRA, GALÓN…',
      Grupo: 'Familia del producto. De ella toma las cuentas contables.',
      'Existencia mínima': 'Si la existencia baja de esta cantidad, el producto aparece en rojo en el reporte **Existencias**.',
      'Existencia máxima': 'Cantidad que no conviene superar. Es solo un dato de referencia.',
      'Maneja lotes y vencimiento': 'Pide el número de lote en cada movimiento. No se puede cambiar cuando el producto ya tiene movimientos.',
      'Es servicio (no lleva existencias)': 'Para cobros que no se guardan en bodega, como fletes o mano de obra.',
      'Cuenta de inventario': 'Solo si este producto usa una cuenta distinta a la de su grupo.',
      'Cuenta de costo': 'Solo si este producto usa una cuenta distinta a la de su grupo.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: [DESACTIVA],
    related: ['/inventario/grupos', '/inventario/importar', '/inventario/reportes/existencias'],
  },
  {
    path: '/inventario/bodegas',
    summary: 'Los lugares donde se guarda producto: bodegas, sucursales o salas de venta.',
    tasks: [{ title: 'Agregar una bodega', steps: ['Presione **Agregar** (`F2`).', 'Escriba un código corto y el nombre.', 'Grabe con `F10`.'] }],
    fields: { Código: 'Hasta 5 caracteres, por ejemplo B1 o SUC01.', Nombre: 'Nombre de la bodega o sucursal.', 'Mostrar inactivos': INACTIVOS },
    tips: [DESACTIVA, 'El costo promedio de un producto es uno solo para todas las bodegas.'],
    related: ['/inventario/movimientos'],
  },
  {
    path: '/inventario/grupos',
    summary: 'Las familias de productos. Cada grupo indica en qué cuentas contables se registran sus productos.',
    tasks: [
      {
        title: 'Agregar un grupo',
        steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre.', 'Elija la cuenta de inventario y la cuenta de costo.', 'Grabe con `F10`.'],
      },
    ],
    fields: {
      Código: 'Hasta 10 caracteres.',
      Nombre: 'Nombre de la familia de productos.',
      'Cuenta de inventario': 'Cuenta de activo donde se registra el valor de los productos del grupo.',
      'Cuenta de costo': 'Cuenta que recibe el costo cuando el producto sale y el tipo de movimiento no tiene su propia contrapartida.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Si la empresa contabiliza el inventario, un producto sin cuenta (propia o de su grupo) no deja grabar sus movimientos.', DESACTIVA],
    related: ['/inventario/productos', '/contabilidad/catalogo'],
  },
  {
    path: '/inventario/tipos-movimiento',
    summary: 'Las razones por las que entra o sale producto: compra, ajuste, consumo interno, transferencia… Cada tipo dice contra qué cuenta se contabiliza.',
    tasks: [
      {
        title: 'Agregar un tipo de movimiento',
        steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre.', 'Elija si es entrada, salida o transferencia, y la clase.', 'Elija la contrapartida contable y grabe con `F10`.'],
      },
    ],
    fields: {
      Código: 'Hasta 3 caracteres, por ejemplo EC para entrada por compra.',
      Movimiento: 'Entrada, salida o transferencia. No se puede cambiar después; si se equivocó, cree otro tipo.',
      Clase: 'Para qué sirve el tipo. **Compra** pide proveedor. **Inventario inicial** es la que se usa en **Importar**.',
      'Contrapartida contable': 'La otra cuenta de la partida. En una compra suele ser la de proveedores; en un ajuste, una de gasto o ingreso.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Una entrada siempre necesita contrapartida si la empresa contabiliza el inventario. Una salida puede dejarla vacía y usar la cuenta de costo.', DESACTIVA],
    related: ['/inventario/movimientos', '/inventario/configuracion'],
  },
  {
    path: '/inventario/cierre',
    summary: 'Cierra los meses de inventario ya revisados para que no se graben más movimientos en ellos.',
    tasks: [
      { title: 'Cerrar un mes', steps: ['Compare la **Valorización** con el saldo contable.', 'Elija el año, presione **Cerrar** en la fila del mes y confirme.'] },
      { title: 'Reabrir un mes', steps: ['Presione **Reabrir** en la fila del mes.', 'Escriba el motivo, que queda en la bitácora, y confirme.'] },
    ],
    fields: { Año: 'Año de los meses que se muestran.' },
    tips: ['Este cierre es aparte del cierre de mes de Contabilidad. Cierre primero el inventario.'],
    related: ['/contabilidad/periodos', '/inventario/reportes/valorizacion'],
  },
  {
    path: '/inventario/importar',
    summary: 'Carga muchos productos o el inventario inicial de una sola vez, copiando las filas desde Excel.',
    tasks: [
      {
        title: 'Importar desde Excel',
        steps: [
          'Elija si va a importar **Productos** o el **Inventario inicial**.',
          'Ordene las columnas de su hoja como se indica en la pantalla.',
          'Copie las filas en Excel, sin los encabezados, y péguelas en el cuadro.',
          'Presione **Revisar**. Todavía no se graba nada; si hay errores se indica la fila.',
          'Cuando todo esté correcto, presione **Importar**.',
        ],
        note: 'Primero los productos y después el inventario inicial.',
      },
    ],
    fields: {
      'Qué importa': '**Productos** crea o actualiza el catálogo. **Inventario inicial** registra las cantidades y costos con los que se empieza.',
      'Tipo de movimiento': 'Solo aparecen los de clase **Inventario inicial**. Si no hay ninguno, créelo en **Tipos de movimiento**.',
      'Fecha de corte': 'Día al que corresponden las existencias iniciales.',
    },
    tips: [
      'Es todo o nada: si una fila tiene un problema, no se importa ninguna.',
      'Si un código de producto ya existe, se actualizan su descripción, unidad y grupo.',
      'No importe dos veces el inventario inicial: las cantidades se sumarían.',
    ],
    related: ['/inventario/productos', '/inventario/tipos-movimiento'],
  },
  {
    path: '/inventario/configuracion',
    summary: 'Define cómo trabaja el inventario de esta empresa. Los cambios se guardan al momento, sin botón de grabar.',
    fields: {
      'Contabilizar los movimientos (una partida por documento)': 'Crea la partida contable al grabar cada movimiento. Puede desactivarlo mientras hace pruebas.',
      'Tipo de partida para inventario': 'Tipo con el que se crean esas partidas. Conviene uno propio, por ejemplo IN.',
      'Salidas sin existencia suficiente': '**Bloquear** impide sacar más de lo que hay. **Permitir** deja la existencia en negativo.',
      'Tipo de movimiento para sobrantes': 'Tipo de entrada que usará la toma física cuando se cuente de más.',
      'Tipo de movimiento para faltantes': 'Tipo de salida que usará la toma física cuando se cuente de menos.',
    },
    tips: ['Los movimientos grabados mientras la contabilización está apagada no generan partida después.'],
    related: ['/inventario/tipos-movimiento', '/contabilidad/tipos-partida'],
  },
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
