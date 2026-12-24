import { reportesBancosHelp } from './reportes-bancos'
import type { ScreenHelp } from './types'

export const bancosHelp: ScreenHelp[] = [
  {
    path: '/bancos/documentos',
    summary:
      'Aquí se registra todo lo que entra o sale de las cuentas bancarias: cheques, remesas, notas de cargo y abono, y transferencias. ' +
      'Al grabar se crea la partida contable y, si se marcan, quedan abonados los comprobantes del proveedor.',
    tasks: [
      {
        title: 'Pagar a un proveedor con cheque o transferencia',
        steps: [
          'Presione **Agregar** (`F2`), elija la **Cuenta bancaria** y la **Operación**.',
          'Escriba el proveedor: aparecen sus comprobantes con saldo.',
          'Marque los que va a pagar. El monto se llena solo; si paga una parte, escriba el **Abono**.',
          'Revise que la diferencia sea cero y presione **Grabar** (`F10`).',
        ],
        note: 'El número del cheque se toma del próximo de la chequera si lo deja vacío.',
      },
      {
        title: 'Emitir un cheque de gasto',
        steps: [
          'Presione **Agregar** y elija la cuenta, la operación, la fecha y el monto.',
          'Escriba a nombre de quién va y el concepto.',
          'En **Contrapartida** busque la cuenta del gasto. El monto que falta se escribe solo.',
          'Grabe con `F10`.',
        ],
      },
      {
        title: 'Pasar dinero entre cuentas propias',
        steps: ['Elija una operación de clase transferencia.', 'En **Cuenta propia de destino** elija la cuenta que recibe.', 'Escriba el monto y grabe. No necesita contrapartida.'],
        note: 'Un solo documento sale de una cuenta y entra en la otra.',
      },
      {
        title: 'Anular un cheque',
        steps: ['Abra el cheque desde la lista.', 'Presione **Anular** (`F8`) y escriba el motivo.'],
        note: 'La partida queda sin efecto y los comprobantes pagados recuperan su saldo. Si el mes ya está cerrado se pide una fecha y se crea la partida inversa.',
      },
    ],
    fields: {
      Mes: 'Mes de trabajo. Al cambiarlo aquí cambia también en los otros módulos.',
      Clase: 'Muestra solo cheques, remesas, notas o transferencias.',
      'Cuenta bancaria': 'Cuenta de la que sale o a la que entra el dinero.',
      Operación: 'Tipo de movimiento. Define si el dinero entra o sale y en qué tipo de partida se contabiliza.',
      Número: 'Vacío toma el siguiente: el próximo cheque de la cuenta o un correlativo del tipo de movimiento.',
      Fecha: 'Fecha del documento y de su partida. El mes debe estar abierto en Bancos y en Contabilidad.',
      Monto: 'Valor del cheque, remesa o nota, sin el impuesto a operaciones financieras.',
      'Cuenta propia de destino': 'Elíjala solo si el dinero pasa a otra cuenta de la misma empresa.',
      'Impuesto a operaciones financieras': 'Se propone según el porcentaje de la configuración. Puede corregirlo o ponerlo en cero.',
      'Se cobra desde': 'Para cheques posfechados: día desde el que se puede cobrar. La disponibilidad lo resta aparte.',
      Proveedor: 'Al elegirlo se muestran sus comprobantes pendientes para abonarlos con este pago.',
      'A nombre de': 'Como va escrito en el cheque. Se propone el nombre del proveedor.',
      'Recibido de': 'Quién entregó el dinero. Es opcional.',
      Concepto: 'Aparece en la partida, en el libro auxiliar y en la conciliación.',
      'Número correcto': 'Corrige un número mal escrito sin anular el documento.',
    },
    columns: {
      Abono: 'Lo que este pago abona a cada comprobante. No puede pasar de su saldo.',
      Cargo: 'Lo que se carga a la cuenta de la contrapartida.',
    },
    tips: [
      'La línea del banco no se escribe: el sistema la agrega sola.',
      'Un documento ya conciliado no se modifica ni se anula hasta que se reabra su conciliación.',
      'El número de un cheque anulado no se vuelve a usar.',
    ],
    questions: [
      { q: '¿Por qué no aparecen los comprobantes del proveedor?', a: 'Porque no tienen saldo o porque Cuentas por pagar no está activo en la empresa.' },
      { q: '¿Por qué no me deja modificar?', a: 'Porque el documento está anulado, conciliado o su mes está cerrado.' },
    ],
    related: ['/bancos/conciliacion', '/cuentas-por-pagar/documentos', '/bancos/reportes/libro-auxiliar'],
  },
  {
    path: '/bancos/conciliacion',
    summary: 'Compara lo que dice el banco con lo que dicen los libros. Se marca lo que aparece en el estado de cuenta y lo demás queda pendiente para el mes siguiente.',
    tasks: [
      {
        title: 'Conciliar un mes',
        steps: [
          'Elija la cuenta bancaria y el mes.',
          'Escriba el **Saldo según el banco**, el último del estado de cuenta.',
          'Marque cada movimiento que aparece en el estado de cuenta.',
          'Registre lo que falte, como comisiones o intereses, en **Emisión de documentos**.',
          'Cuando la diferencia sea cero, presione **Cerrar conciliación**.',
        ],
        note: 'Puede dejarla a medias: **Grabar** (`F10`) guarda lo marcado sin cerrar.',
      },
    ],
    fields: {
      'Cuenta bancaria': 'Cuenta que se va a conciliar.',
      Mes: 'Se muestran los movimientos hasta el último día de este mes que no se habían conciliado antes.',
      'Saldo según el banco': 'El saldo final del estado de cuenta. Si la cuenta está en rojo, elija **Sobregiro**.',
      'Preparado por': 'Sale en el reporte impreso.',
      'Revisado por': 'Sale en el reporte impreso.',
      'Autorizado por': 'Sale en el reporte impreso.',
      'Ver solo lo pendiente': 'Oculta lo que ya marcó.',
      'Motivo para reabrir': 'Por qué se vuelve a abrir una conciliación cerrada. Queda en la bitácora.',
    },
    buttons: {
      'Cerrar conciliación': 'Se habilita cuando la diferencia es cero. Protege lo conciliado contra cambios.',
      Reabrir: 'Vuelve a abrir la última conciliación cerrada, con un motivo.',
    },
    questions: [
      { q: 'La diferencia no da cero, ¿qué reviso?', a: 'Que el saldo del banco esté bien escrito, que no falten notas de cargo o abono, y que la diferencia no sea el monto de un movimiento marcado por error.' },
    ],
    related: ['/bancos/documentos', '/bancos/sin-documento'],
  },
  {
    path: '/bancos/sin-documento',
    summary: 'Muestra partidas que tocan la cuenta contable del banco y no tienen documento en Bancos. Son la causa usual de que Bancos y Contabilidad no cuadren.',
    tasks: [
      {
        title: 'Registrar un movimiento que solo está en contabilidad',
        steps: ['Elija la cuenta bancaria y el mes.', 'Presione **Registrar** en la línea.', 'Elija la operación y confirme.'],
        note: 'Se crea solo el documento bancario. La partida ya existe y no cambia.',
      },
    ],
    fields: {
      'Cuenta bancaria': 'Cuenta cuya cuenta contable se va a revisar.',
      Mes: 'Mes de las partidas.',
      Operación: 'Solo aparecen las que coinciden con la entrada o salida de la partida.',
      Número: 'Vacío toma el siguiente correlativo.',
      'A nombre de': 'Opcional.',
    },
    tips: ['Si varias cuentas bancarias usan la misma cuenta contable, revise a cuál corresponde antes de registrar.'],
    related: ['/bancos/reportes/saldos', '/contabilidad/partidas'],
  },
  {
    path: '/bancos/cuentas',
    summary: 'Las cuentas bancarias de la empresa, con su cuenta contable, su saldo inicial y su chequera.',
    tasks: [
      {
        title: 'Agregar una cuenta bancaria',
        steps: ['Presione **Agregar** (`F2`).', 'Elija el banco y escriba el número y la descripción.', 'Elija la **Cuenta contable** y escriba el saldo inicial con su fecha.', 'Grabe con `F10`.'],
      },
    ],
    fields: {
      Banco: 'Se agregan en la pantalla **Bancos**.',
      'Número de cuenta': 'Como aparece en el estado de cuenta.',
      Descripción: 'Nombre corto para reconocerla, por ejemplo “Planilla”.',
      Clase: 'Corriente, ahorro o a plazo.',
      'Cuenta contable': 'Cuenta de activo donde se contabiliza. Lo mejor es que cada cuenta bancaria tenga la suya.',
      'Saldo inicial': 'Saldo en libros el día en que empieza a usar Bancos.',
      'Fecha del saldo inicial': 'Los movimientos anteriores a este día no cuentan.',
      'Próximo cheque': 'Número que se propone en el siguiente cheque. Cámbielo al empezar una chequera nueva.',
      'Tasa de interés (%)': 'Solo para depósitos a plazo o de ahorro.',
      'Fecha de apertura': 'Opcional.',
      'Fecha de vencimiento': 'Solo para depósitos a plazo.',
      'Exenta del impuesto a operaciones financieras': 'Márquela para que no se proponga el impuesto en sus pagos.',
      'Incluir en la disponibilidad': 'Quite la marca si el dinero no se puede usar, como un depósito en garantía.',
      Observaciones: 'Cualquier dato que quiera recordar de la cuenta.',
    },
    related: ['/bancos/bancos', '/contabilidad/catalogo'],
  },
  {
    path: '/bancos/bancos',
    summary: 'La lista de bancos con los que trabaja la empresa.',
    tasks: [{ title: 'Agregar un banco', steps: ['Presione **Agregar** (`F2`).', 'Escriba un código corto y el nombre.', 'Grabe con `F10`.'] }],
    fields: { Código: 'Hasta cinco letras o números.', Nombre: 'Nombre del banco.' },
    related: ['/bancos/cuentas'],
  },
  {
    path: '/bancos/tipos-movimiento',
    summary: 'Las operaciones que se pueden hacer en Bancos. Cada una dice si el dinero entra o sale y en qué tipo de partida se registra.',
    tasks: [
      {
        title: 'Agregar un tipo de movimiento',
        steps: ['Presione **Agregar** (`F2`) y escriba código y nombre.', 'Elija la **Clase** y el **Efecto en la cuenta**.', 'Elija el **Tipo de partida** y grabe.'],
      },
    ],
    fields: {
      Código: 'Hasta siete letras o números, por ejemplo CHQ.',
      Nombre: 'Como se verá al elegir la operación.',
      Clase: 'Los cheques usan la numeración de la chequera; las transferencias permiten elegir una cuenta propia de destino.',
      'Efecto en la cuenta': 'Si el dinero entra o sale.',
      'Tipo de partida': 'Tipo con el que se numera la partida que se crea.',
    },
    related: ['/bancos/documentos', '/contabilidad/tipos-partida'],
  },
  {
    path: '/bancos/cierre',
    summary: 'Cierra los meses de Bancos ya conciliados para que nadie los cambie.',
    tasks: [
      { title: 'Cerrar un mes', steps: ['Cierre antes la conciliación de cada cuenta.', 'Presione **Cerrar** en la fila del mes y confirme.'] },
      { title: 'Reabrir un mes', steps: ['Presione **Reabrir** en la fila del mes.', 'Escriba el motivo, que queda en la bitácora, y confirme.'] },
    ],
    fields: { Año: 'Año de los meses que se muestran.' },
    tips: ['Este cierre es aparte del de Contabilidad.'],
    related: ['/bancos/conciliacion', '/contabilidad/periodos'],
  },
  {
    path: '/bancos/configuracion',
    summary: 'Valores del impuesto a operaciones financieras que se propone al pagar. Los cambios se guardan al momento.',
    fields: {
      Porcentaje: 'Se aplica a cada salida que pase del monto. Con cero no se propone nada.',
      'Se sugiere en montos mayores que': 'Los pagos de este monto o menos no proponen impuesto.',
      'Vigente desde': 'El valor nuevo se usa desde este día. Los documentos anteriores no cambian.',
      'Cuenta del impuesto': 'Cuenta de gasto donde se carga el impuesto.',
    },
    tips: ['Confirme con su contador si la empresa todavía debe registrar este impuesto.'],
    related: ['/bancos/documentos'],
  },
  ...reportesBancosHelp,
]
