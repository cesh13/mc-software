import type { ScreenHelp } from './types'

const EXPORT = 'Use **PDF** o **Excel** para guardarlo.'

export const cobrosHelp: ScreenHelp[] = [
  {
    path: '/cobros/recibos',
    summary: 'Lo que pagan los clientes: en efectivo, con cheque, depósito o transferencia.',
    tasks: [
      {
        title: 'Registrar un pago',
        steps: ['Presione **Agregar** (`F2`).', 'Busque al cliente. Aparece todo lo que debe.', 'Elija la forma de pago y escriba el **Monto recibido**.', 'Presione **Repartir al más antiguo** o escriba cuánto se aplica a cada documento.', 'Grabe con `F10` e imprima el recibo con `F9`.'],
        note: 'Lo que no se aplica queda a favor del cliente.',
      },
      { title: 'Usar un anticipo del cliente', steps: ['Abra el recibo que tiene monto en **Sin aplicar**.', 'Presione **Aplicar saldo a favor** y elija los documentos.'] },
      { title: 'Registrar un cheque rechazado', steps: ['Abra el recibo del cheque.', 'Presione **Cheque rechazado**, escriba la fecha y el motivo.'], note: 'El cliente vuelve a deber los documentos que pagó con ese cheque.' },
      { title: 'Anular un recibo', steps: ['Abra el recibo y presione **Anular** (`F8`).', 'Escriba el motivo.'], note: 'Si ya está en una remesa, anule primero la remesa.' },
    ],
    fields: {
      Mes: 'Mes de los recibos que se ven.',
      'Número, cliente o cheque': 'Busca entre los recibos del mes.',
      Cliente: 'Al elegirlo aparece lo que debe.',
      Cobrador: 'Quién recibió el pago.',
      'Forma de pago': 'El efectivo y los cheques quedan en caja hasta hacer la remesa. Los depósitos y transferencias entran de una vez al banco.',
      'Monto recibido': 'Todo lo que entregó el cliente, aunque una parte quede a su favor.',
      'Banco del cheque': 'Banco que aparece en el cheque.',
      'No. de cheque': 'Sirve para encontrarlo si lo rechazan.',
      'Se cobra desde': 'Llénelo si el cheque tiene fecha futura. No se podrá remesar antes.',
      'Cuenta de banco': 'Cuenta donde cayó el dinero.',
      Referencia: 'Número del depósito o de la transferencia.',
      'Fecha del rechazo': 'Día en que el banco devolvió el cheque.',
      Fecha: 'Fecha del recibo, o la fecha en que se aplica el saldo.',
    },
    columns: { 'Sin aplicar': 'Lo que queda a favor del cliente.', Estado: 'En caja, remesado, en banco, anulado o cheque rechazado.' },
    questions: [{ q: 'La venta fue de contado. ¿Hago un recibo?', a: 'No. Al facturar de contado a un cliente registrado, el recibo se crea solo.' }],
    related: ['/cobros/remesas', '/cobros/reportes/estado-cuenta'],
  },
  {
    path: '/cobros/documentos',
    summary: 'Lo que debe cada cliente: facturas, notas y cargos pendientes, y los abonos que tiene a favor.',
    tasks: [
      { title: 'Ver qué pagó un documento', steps: ['Marque **Incluir los ya pagados** si ya no tiene saldo.', 'Haga clic en el documento.'] },
      { title: 'Usar una nota de crédito para pagar otro documento', steps: ['Haga clic en la nota, que aparece en la columna **A favor**.', 'Presione **Aplicar a documentos**.'] },
      { title: 'Cargar intereses u otro cobro', steps: ['Presione **Agregar cargo**.', 'Elija el cliente, el monto, el concepto y la cuenta contable.'], note: 'No es un documento fiscal. Si el cobro lleva IVA, use una nota de débito.' },
      { title: 'Quitar un pago mal aplicado', steps: ['Abra el documento.', 'Presione **Quitar** junto al pago. El monto queda a favor del cliente.', 'Aplíquelo al documento correcto.'] },
    ],
    fields: {
      Cliente: 'Vacío muestra todos los clientes.', 'Número o concepto': 'Busca entre los documentos de la lista.',
      'Incluir los ya pagados': 'Muestra también los que ya no tienen saldo.', Concepto: 'Por qué se hace. Sale en el estado de cuenta.',
      Vence: 'Vacío: vence el mismo día.', 'Cuenta contable': 'La otra cuenta de la partida.', Monto: 'Monto total del cargo o del abono.', Motivo: 'Queda en la bitácora.',
    },
    related: ['/ventas/documentos', '/cobros/recibos'],
  },
  {
    path: '/cobros/remesas',
    summary: 'El efectivo y los cheques que se llevan de la caja al banco.',
    tasks: [{ title: 'Hacer una remesa', steps: ['Presione **Agregar** (`F2`).', 'Elija la cuenta de banco. Los recibos en caja ya vienen marcados.', 'Quite los que no va a depositar y compare el total con lo que lleva.', 'Grabe con `F10`.'] }],
    fields: { Mes: 'Mes de las remesas que se ven.', Fecha: 'Día del depósito. Solo salen los recibos hasta ese día.', 'Cuenta de banco': 'Donde se deposita.', 'No. de remesa del banco': 'Número del comprobante del banco. Ayuda a conciliar.', Motivo: 'Queda en la bitácora.' },
    tips: ['Los cheques con fecha futura no se pueden marcar hasta que llegue su día.', 'Al anular una remesa los recibos regresan a la caja.', 'Si usa **Bancos**, la remesa aparece en **Movimientos sin documento**: enlácela ahí para conciliarla. Su partida ya está hecha.'],
    related: ['/cobros/recibos'],
  },
  {
    path: '/cobros/clientes',
    summary: 'El límite, el plazo, el vendedor y la lista de precios de cada cliente.',
    tasks: [{ title: 'Dar crédito a un cliente', steps: ['Busque al cliente.', 'Escriba el límite y los días de crédito.', 'Grabe con `F10`.'] }],
    fields: {
      Cliente: 'Los clientes se crean en **Clientes y proveedores**.', 'Límite de crédito': 'Lo más que puede deber. Al pasarlo, el sistema avisa o no deja facturar, según la configuración.',
      'Días de crédito': 'Plazo que se propone al facturar.', Vendedor: 'Se propone al facturar.', 'Lista de precios': 'Precios especiales de este cliente.',
      'Cuenta contable del cliente': 'Llénela solo si lleva una cuenta aparte.', 'Cliente exento de IVA': 'Sus ventas salen sin IVA. Guarde el documento que lo respalda.',
      'Crédito suspendido': 'Solo se le puede vender de contado.', Observaciones: 'Nota interna.',
    },
    related: ['/terceros', '/ventas/listas-precios'],
  },
  {
    path: '/cobros/vendedores',
    summary: 'Las personas que venden o cobran. Se usan en las facturas, los recibos y los reportes.',
    tasks: [{ title: 'Agregar un vendedor', steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre, y grabe con `F10`.'] }],
    fields: { Código: 'Código corto. No se puede repetir.', Nombre: 'Nombre completo.' },
  },
  {
    path: '/cobros/cierre',
    summary: 'Cierra un mes de cobros para que ya no cambien sus recibos, remesas ni cargos.',
    tasks: [{ title: 'Cerrar un mes', steps: ['Compare **Antigüedad de saldos** con la cuenta de clientes en contabilidad.', 'Presione **Cerrar** en el mes y confirme.'] }],
    fields: { Año: 'Año de los meses que se muestran.' },
    related: ['/cobros/reportes/antiguedad'],
  },
  {
    path: '/cobros/configuracion',
    summary: 'Las cuentas contables de los cobros y qué hacer cuando un cliente pasa su límite.',
    fields: {
      'Contabilizar los cobros': 'Si se quita, los recibos no hacen partida.', 'Tipo de partida': 'Tipo con que se graban las partidas de cobros.',
      'Cuenta de clientes': 'Donde se carga lo que deben los clientes.', 'Cuenta de caja': 'Donde entra el efectivo y los cheques del día.',
      'Cuenta de cheques postfechados': 'Donde esperan los cheques con fecha futura.', 'Cuenta de tarjetas y transferencias': 'Para las ventas de contado que no se pagan en efectivo.',
      'Si el cliente pasa su límite o tiene saldo vencido': 'Qué hace el sistema al facturarle al crédito.',
      'Efectivo del mes a vigilar por cliente': 'Monto que hace aparecer al cliente en **Cobros en efectivo**.',
    },
  },
  {
    path: '/cobros/reportes/estado-cuenta',
    summary: 'Todo lo que un cliente compró y pagó en un rango de fechas, con su saldo.',
    tasks: [{ title: 'Enviar el estado de cuenta a un cliente', steps: ['Busque al cliente y escriba las fechas.', 'Presione **PDF** y envíe el archivo.'] }],
    fields: { Cliente: 'Busque por código, nombre, NRC o NIT.', Desde: 'Lo anterior a este día va resumido en **Saldo anterior**.', Hasta: 'Último día que se incluye.' },
    tips: ['Un saldo negativo es dinero a favor del cliente.'],
  },
  {
    path: '/cobros/reportes/antiguedad',
    summary: 'Lo que debe cada cliente, separado por los días que lleva pendiente.',
    tasks: [{ title: 'Ver la cartera al cierre de un mes', steps: ['En **A la fecha** escriba el último día del mes.', EXPORT] }],
    fields: { 'A la fecha': 'El reporte muestra los saldos como estaban ese día.', 'Contar los días desde': 'La fecha del documento, como en el sistema anterior, o la fecha en que vence.' },
    columns: { 'A favor': 'Anticipos y notas de crédito que no se han aplicado.', Saldo: 'Lo que debe menos lo que tiene a favor.' },
  },
  {
    path: '/cobros/reportes/vencimientos',
    summary: 'Los documentos vencidos y los que están por vencer, para saber a quién cobrar.',
    tasks: [{ title: 'Preparar los cobros de la semana', steps: ['En **Vencen hasta** escriba el último día de la semana.', EXPORT] }],
    fields: { 'Vencen hasta': 'Incluye todo lo que ya venció y lo que vence hasta ese día.' },
  },
  {
    path: '/cobros/reportes/efectivo',
    summary: 'Clientes que pagaron mucho efectivo en el mes. Sirve para los controles de prevención de lavado de dinero.',
    fields: { Mes: 'Se suma el efectivo de todo el mes por cliente.' },
    tips: ['El monto se cambia en **Configuración** de Cuentas por cobrar.', 'Es una lista para revisar. El aviso a las autoridades se hace aparte.'],
  },
]
