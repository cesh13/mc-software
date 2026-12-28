import type { ScreenHelp } from './types'

const PROVEEDOR = 'Escriba código, nombre, NRC o NIT y elija de la lista.'

export const cuentasPorPagarHelp: ScreenHelp[] = [
  {
    path: '/cuentas-por-pagar/documentos',
    summary:
      'Aquí se ingresan las compras y las notas de los proveedores. De aquí salen la provisión contable, el libro de compras, la entrada de mercadería al ' +
      'inventario y lo que se debe a cada proveedor.',
    tasks: [
      {
        title: 'Ingresar una compra',
        steps: [
          'Presione **Agregar** (`F2`) y elija el proveedor y el tipo de comprobante.',
          'Escriba el número y las fechas. Si deja vacío **Vence**, se calcula con los días de crédito del proveedor.',
          'Escriba el monto **Gravado**. El IVA, la retención y la percepción se calculan solos.',
          'En **Distribución del costo o gasto** elija la cuenta. El monto se llena solo.',
          'Compare el **Total a pagar** con el documento y presione **Grabar** (`F10`).',
        ],
        note: 'La partida se crea después, en **Generar provisión**, o de una vez si marca **Contabilizar al grabar**.',
      },
      {
        title: 'Ingresar una compra leyendo el DTE',
        steps: ['Presione **Agregar** y luego **Leer DTE (JSON)**.', 'Elija el archivo que envió el proveedor.', 'Revise los datos, elija la cuenta de gasto o los productos y grabe.'],
        note: 'El proveedor se busca por su NRC o NIT. Si no está registrado, agréguelo primero.',
      },
      {
        title: 'Ingresar una compra de mercadería',
        steps: [
          'Llene el comprobante como siempre.',
          'Marque **Ingresar mercadería al inventario**.',
          'Escriba cada producto con su bodega, la cantidad y el total sin IVA que dice la factura.',
          'Grabe. Entra al inventario y se contabiliza en una sola partida.',
        ],
      },
      {
        title: 'Aplicar una nota de crédito',
        steps: ['Presione **Agregar** y elija el proveedor y un tipo de nota.', 'En **Se aplica a** elija el comprobante.', 'Escriba los montos y grabe. El saldo del comprobante baja.'],
      },
    ],
    fields: {
      Mes: 'Mes en que se recibieron. Es el mes de trabajo de todos los módulos.',
      Mostrar: 'Todos, solo los que tienen saldo, los vencidos o los que faltan de provisionar.',
      Tipo: 'Muestra solo los de ese tipo.',
      Proveedor: PROVEEDOR,
      'Tipo de comprobante': 'Dice si aumenta o disminuye la deuda y si va al libro de compras.',
      Número: 'El sistema no deja repetirlo para el mismo proveedor y tipo.',
      'Se aplica a': 'Comprobante al que la nota le aumenta o le baja el saldo.',
      'Fecha del comprobante': 'La fecha impresa en el documento.',
      'Fecha de recibido': 'Desde aquí se cuentan los días de crédito. Su mes debe estar abierto.',
      Vence: 'Vacío se calcula solo. Según la configuración pasa al viernes de esa semana.',
      'Mes del libro de compras': 'Úselo solo si va a declarar el documento en un mes distinto al de su fecha.',
      Gravado: 'Compra gravada, sin IVA.',
      'Exento y no sujeto': 'Lo que no paga IVA.',
      IVA: 'Se calcula del gravado. Corríjalo si el documento dice otra cosa por centavos.',
      'IVA retenido (-)': 'Se propone si la empresa es gran contribuyente y el proveedor no. Se resta del total.',
      'IVA percibido (+)': 'Se propone si el proveedor es gran contribuyente y la empresa no. Se suma al total. En servicios póngalo en cero.',
      'Renta retenida (-)': 'Por ejemplo, en honorarios. Se resta del total.',
      'Otros cargos (+)': 'Fovial, Cotrans, propina u otros cobros que no son base del IVA.',
      'Ingresar mercadería al inventario': 'Abre la lista de productos. La compra se contabiliza al grabar.',
      'Contabilizar al grabar': 'Crea la partida de una vez, sin esperar a **Generar provisión**.',
      'Es saldo inicial (contabilidad ya lo tiene)': 'Para cargar lo que ya se debía al empezar. No crea partida.',
      'Orden de compra': 'Opcional. También sirve para buscar.',
      'Comprobante de retención': 'Número del comprobante de retención entregado al proveedor.',
      'Código de generación': 'El código largo del documento electrónico.',
      'Número de control': 'El que empieza con DTE.',
      'Sello de recepción': 'El que devuelve el Ministerio de Hacienda.',
    },
    columns: {
      'Total sin IVA': 'Lo que dice la factura por esa línea. El costo unitario se calcula al dividirlo entre la cantidad.',
      Saldo: 'Lo que falta por pagar, con notas y abonos ya aplicados.',
    },
    buttons: {
      'Leer DTE (JSON)': 'Llena el comprobante con el archivo del documento electrónico.',
      'Volver a calcular el IVA': 'Descarta el IVA, la retención y la percepción escritos a mano.',
      'Declarar en otro mes': 'Permite elegir otro mes para el libro de compras.',
    },
    tips: [
      'Un comprobante ya provisionado no se modifica: anule la provisión, corríjalo y vuelva a generarla.',
      'Un comprobante con abonos o notas no se anula hasta anular esos movimientos.',
    ],
    questions: [
      { q: '¿Por qué dice “Falta distribuir”?', a: 'La suma de cuentas y productos debe ser igual al gravado, más el exento, más los otros cargos.' },
      { q: '¿Cómo se paga?', a: 'En **Bancos › Emisión de documentos**, eligiendo el proveedor y marcando sus comprobantes.' },
    ],
    related: ['/cuentas-por-pagar/provision', '/bancos/documentos', '/inventario/movimientos', '/terceros'],
  },
  {
    path: '/cuentas-por-pagar/provision',
    summary: 'Crea la partida contable de los comprobantes que todavía no la tienen: carga el gasto y el IVA, y abona a proveedores.',
    tasks: [
      {
        title: 'Generar la provisión',
        steps: ['Revise la lista y quite la marca a lo que no quiera incluir.', 'Ponga la **Fecha de la partida** y el concepto.', 'Presione **Generar provisión**.'],
      },
      {
        title: 'Corregir un comprobante ya provisionado',
        steps: ['Busque la provisión en la lista de abajo y presione **Anular**.', 'Modifique el comprobante.', 'Genere la provisión otra vez.'],
      },
    ],
    fields: {
      'Recibidos hasta': 'Muestra solo los recibidos hasta ese día.',
      'Fecha de la partida': 'Con esta fecha queda la partida en Contabilidad.',
      Concepto: 'Aparece en la partida.',
      Partida: 'Una sola para todos los comprobantes o una para cada uno. Vacío usa lo que diga la configuración.',
    },
    questions: [{ q: '¿Por qué no se puede anular una provisión?', a: 'Porque alguno de sus comprobantes ya tiene abonos. Anule primero esos pagos.' }],
    related: ['/cuentas-por-pagar/documentos', '/cuentas-por-pagar/reportes/saldos-contables'],
  },
  {
    path: '/cuentas-por-pagar/quedan',
    summary: 'El quedan es el recibo que se entrega al proveedor cuando deja sus documentos, con el día en que se le va a pagar.',
    tasks: [
      {
        title: 'Hacer un quedan',
        steps: ['Presione **Agregar** (`F2`) y elija el proveedor.', 'Marque los comprobantes que entregó.', 'Revise el día de pago y grabe con `F10`.', 'Presione **Imprimir** (`F9`).'],
      },
    ],
    fields: { Proveedor: PROVEEDOR, Fecha: 'Día en que se entrega el quedan.', 'Se paga el': 'Se propone el viernes del último vencimiento.', Observaciones: 'Sale impreso.' },
    tips: ['Un comprobante solo puede estar en un quedan vigente.', 'El quedan no cambia ningún saldo ni crea partidas.'],
    related: ['/cuentas-por-pagar/reportes/programacion'],
  },
  {
    path: '/cuentas-por-pagar/abonos',
    summary: 'Registra pagos que no salen de una cuenta bancaria: efectivo, compensaciones o arreglos.',
    tasks: [
      {
        title: 'Registrar un pago en efectivo',
        steps: ['Elija el proveedor y marque los comprobantes.', 'Escriba la referencia, como el número de recibo.', 'Elija la **Cuenta de contrapartida**, por ejemplo Caja.', 'Grabe con `F10`.'],
      },
    ],
    fields: {
      Proveedor: PROVEEDOR,
      Fecha: 'Fecha del abono y de su partida.',
      Referencia: 'Número de recibo, vale u otro dato para encontrarlo.',
      'Cuenta de contrapartida': 'De dónde sale el dinero o contra qué se compensa.',
      'Contabilidad ya tiene este pago: no crear partida': 'Úselo solo si el pago ya se registró con una partida. Se pide el motivo.',
      Motivo: 'Por qué se registra sin partida.',
    },
    tips: ['Los cheques y transferencias se hacen en Bancos. No los repita aquí.', 'Para anular un abono, abra el comprobante y presione **Anular** en la línea del abono.'],
    related: ['/bancos/documentos', '/cuentas-por-pagar/documentos'],
  },
  {
    path: '/cuentas-por-pagar/proveedores',
    summary: 'Las condiciones de cada proveedor: su cuenta contable, sus días de crédito y lo que se le debe hoy.',
    tasks: [{ title: 'Cambiar las condiciones de un proveedor', steps: ['Búsquelo y haga clic en su fila.', 'Escriba los días de crédito y, si hace falta, sus cuentas.', 'Grabe con `F10`.'] }],
    fields: {
      'Solo con saldo': 'Muestra solo a quienes se les debe.',
      'Cuenta de proveedor': 'Vacía usa la cuenta general de la configuración.',
      'Cuenta de gasto o costo usual': 'Se usa cuando el comprobante no trae distribución.',
      'Días de crédito': 'Con ellos se calcula el vencimiento.',
      'Cuenta bancaria del proveedor': 'Para tenerla a mano al hacer una transferencia.',
    },
    tips: ['El nombre, NRC, NIT y si es gran contribuyente se cambian en **Clientes y proveedores**.'],
    related: ['/terceros', '/cuentas-por-pagar/configuracion'],
  },
  {
    path: '/cuentas-por-pagar/tipos-comprobante',
    summary: 'Los tipos de documento que entregan los proveedores: crédito fiscal, factura, notas, recibos.',
    tasks: [{ title: 'Agregar un tipo de comprobante', steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre.', 'Indique su efecto en la deuda y si es una nota.', 'Grabe con `F10`.'] }],
    fields: {
      Código: 'Hasta cinco letras o números, por ejemplo CCF.',
      'Efecto en la deuda': 'Una compra o nota de débito aumenta; una nota de crédito disminuye.',
      'Tipo de documento de Hacienda': 'Si lo elige, el documento va al libro de compras y se reconoce al leer un DTE.',
      'Es una nota: se aplica a otro comprobante': 'Pide el comprobante que corrige.',
    },
    related: ['/cuentas-por-pagar/documentos'],
  },
  {
    path: '/cuentas-por-pagar/cierre',
    summary: 'Cierra los meses ya revisados para que no se ingresen ni cambien comprobantes de esos meses.',
    tasks: [
      { title: 'Cerrar un mes', steps: ['Revise que no queden comprobantes sin provisionar.', 'Presione **Cerrar** en la fila del mes y confirme.'] },
      { title: 'Reabrir un mes', steps: ['Presione **Reabrir** en la fila del mes.', 'Escriba el motivo, que queda en la bitácora, y confirme.'] },
    ],
    fields: { Año: 'Año de los meses que se muestran.' },
    related: ['/cuentas-por-pagar/provision', '/contabilidad/periodos'],
  },
  {
    path: '/cuentas-por-pagar/configuracion',
    summary: 'Las cuentas que usa la partida de compras y las reglas de vencimiento. Los cambios se guardan al momento.',
    fields: {
      'Tipo de partida': 'Tipo con el que se numeran las provisiones.',
      'Al generar la provisión': 'Una sola partida para todo lo elegido, o una por comprobante.',
      'Cuenta general de proveedores': 'La que usan los proveedores que no tienen cuenta propia.',
      'Cuenta de IVA crédito fiscal': 'Donde se carga el IVA de las compras.',
      'Cuenta de IVA retenido a proveedores': 'Lo retenido que se debe entregar a Hacienda.',
      'Cuenta de IVA percibido por proveedores': 'Lo percibido que se puede acreditar.',
      'Cuenta de renta retenida': 'Lo retenido de renta que se debe entregar a Hacienda.',
      'Tipo de movimiento de inventario': 'Con él entra la mercadería de las compras. Debe ser de clase compra.',
      'Pasar el vencimiento al viernes de esa semana': 'Como en el sistema anterior: los pagos se hacen los viernes.',
      'Rangos de la antigüedad de saldos (días)': 'Los límites de cada columna del reporte, por ejemplo 30, 60, 90, 120.',
    },
    related: ['/cuentas-por-pagar/proveedores', '/cuentas-por-pagar/reportes/antiguedad'],
  },
  {
    path: '/cuentas-por-pagar/reportes/antiguedad',
    summary: 'Cuánto se debe a cada proveedor y desde hace cuánto, en columnas por días.',
    fields: {
      Al: 'Se muestran los saldos que había ese día.',
      'Contar los días desde': 'Desde el vencimiento muestra los atrasos; desde la fecha del comprobante muestra la edad de la deuda.',
      Proveedor: 'Vacío muestra todos.',
      'Ver cada comprobante': 'Agrega el detalle debajo de cada proveedor.',
    },
    tips: ['Los días de cada columna se cambian en la **Configuración** de Cuentas por pagar.'],
    related: ['/cuentas-por-pagar/reportes/programacion', '/cuentas-por-pagar/reportes/estado-cuenta'],
  },
  {
    path: '/cuentas-por-pagar/reportes/estado-cuenta',
    summary: 'Todas las compras, notas y pagos de un proveedor, con el saldo después de cada uno.',
    fields: { Proveedor: PROVEEDOR, Desde: 'Lo anterior a este día se resume en el saldo anterior.', Hasta: 'Último día que se incluye.' },
    related: ['/cuentas-por-pagar/documentos'],
  },
  {
    path: '/cuentas-por-pagar/reportes/programacion',
    summary: 'Lo que hay que pagar cada semana, empezando por lo vencido. Sirve para planear los pagos del viernes.',
    fields: { 'Vencen hasta': 'Vacío muestra todo lo pendiente.', Proveedor: 'Vacío muestra todos.' },
    related: ['/bancos/reportes/disponibilidad', '/cuentas-por-pagar/quedan'],
  },
  {
    path: '/cuentas-por-pagar/reportes/saldos-contables',
    summary: 'Compara lo que se debe según los comprobantes con el saldo de las cuentas de proveedores en Contabilidad.',
    fields: { Al: 'Fecha de la comparación.' },
    questions: [
      { q: '¿Por qué hay diferencia?', a: 'Por comprobantes sin provisionar o por partidas hechas directamente en la cuenta de proveedores.' },
    ],
    related: ['/cuentas-por-pagar/provision', '/contabilidad/reportes/mayor'],
  },
]
