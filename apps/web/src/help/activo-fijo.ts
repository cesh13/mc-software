import type { ScreenHelp } from './types'

const INACTIVOS = 'Muestra también los registros desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.'
const DESACTIVA = '**Eliminar** no borra: desactiva el registro para que no se use en activos nuevos.'
const FILTROS = {
  Al: 'Fecha del reporte. Muestra los activos y la depreciación acumulada como estaban ese día.',
  'Agrupar por': 'Cómo se separan los activos, con un total por cada grupo.',
  'Tipo de activo': 'Todos, solo los que se deprecian o solo los que no.',
  Estado: 'En depreciación: todavía tienen cuotas pendientes. Totalmente depreciados: ya no.',
}

export const activoFijoHelp: ScreenHelp[] = [
  {
    path: '/activo-fijo/activos',
    summary: 'La ficha de cada bien de la empresa: qué es, dónde está, quién lo tiene, cuánto costó y con qué cuentas se deprecia.',
    tasks: [
      {
        title: 'Agregar un activo',
        steps: [
          'Presione **Agregar** (`F2`).',
          'Escriba el código, o solo sus letras y presione **Siguiente código**.',
          'Elija la clasificación. Si ya tiene cuentas y años de vida útil, se llenan solos.',
          'Ponga la fecha y el valor de la compra. Revise la cuota mensual que aparece en el recuadro azul.',
          'Presione **Grabar** (`F10`).',
        ],
      },
      {
        title: 'Registrar un activo que ya se venía depreciando',
        steps: [
          'Agregue el activo con su fecha y valor de compra originales.',
          'Marque **Ya se depreciaba antes de usar este sistema**.',
          'Escriba la depreciación acumulada y el último mes que incluye, y grabe.',
        ],
        note: 'El sistema sigue desde el mes siguiente.',
      },
      {
        title: 'Ver las cuotas de un activo',
        steps: ['Abra el activo desde la lista.', 'Presione **Ver depreciación**. En negro están las cuotas aplicadas y en gris las pendientes.'],
      },
      {
        title: 'Retirar un activo',
        steps: ['Abra el activo y presione **Retirar**.', 'Escriba la fecha y el motivo.'],
        note: 'El retiro no hace partida contable. La de la baja o la venta se elabora a mano en Contabilidad.',
      },
    ],
    fields: {
      'Buscar activo': 'Escriba parte del código, el nombre, el modelo o la serie.',
      'Mostrar retirados': 'Muestra también los activos que ya se retiraron, en gris.',
      Código: 'Hasta 10 letras, números o guiones. No se puede repetir.',
      Clasificación: 'Tipo de bien: mobiliario, vehículos, maquinaria. Trae sus cuentas y sus años de vida útil.',
      'Área o ubicación': 'Dónde está el activo.',
      Responsable: 'Persona a cargo del activo.',
      'Puesta en servicio': 'Fecha en que se empezó a usar. Si la deja vacía, se usa la fecha de compra.',
      Proveedor: 'Opcional. Escriba parte del nombre y elija de la lista. Se registran en **Clientes y proveedores**.',
      'Valor de la compra': 'Lo que costó el activo. Sobre este valor se calcula la depreciación.',
      'Se deprecia': 'Quite la marca en bienes que no pierden valor, como los terrenos.',
      'Valor residual': 'Lo que se espera que valga al final de su vida útil. No se deprecia. Lo normal es cero.',
      'Años de vida útil': 'En cuántos años se deprecia. Puede usar decimales: 2.5 son 30 meses.',
      'Ya se depreciaba antes de usar este sistema': 'Para activos comprados antes de empezar a usar este módulo.',
      'Depreciación acumulada anterior': 'Lo que ya se había depreciado antes de usar este sistema.',
      'Último mes incluido': 'Último mes que cubre esa depreciación acumulada.',
      'Cuotas ya aplicadas': 'Cuántos meses se habían depreciado. Vacío: se cuentan los meses transcurridos.',
      'Cuenta del activo': 'Cuenta donde está registrado el valor de la compra.',
      'Cuenta de depreciación acumulada': 'Se abona cada mes con la cuota.',
      'Cuenta de gasto por depreciación': 'Se carga cada mes con la cuota.',
      'Cuenta de pérdida': 'Se guarda para el retiro o la venta del activo. La depreciación mensual no la usa.',
      'Centro de costo contable': 'Centro que recibe el gasto, si la cuenta lo exige.',
      'Motivo del retiro': 'Por qué deja de usarse: venta, daño, robo, donación.',
    },
    buttons: {
      'Siguiente código': 'Propone el número que sigue según las letras que ya escribió.',
      'Ver depreciación': 'Muestra todas las cuotas del activo, aplicadas y pendientes.',
      Reactivar: 'Devuelve a uso un activo retirado por error.',
    },
    tips: [
      'Si cambia el valor o los años de un activo que ya tiene cuotas, el sistema reparte lo pendiente entre los meses que faltan y le pide confirmar la nueva cuota. Los meses ya generados no cambian.',
      'Al pie de la ficha puede adjuntar la factura, fotos o la garantía.',
    ],
    related: ['/activo-fijo/depreciacion', '/activo-fijo/clasificaciones', '/activo-fijo/reportes/cuadro'],
  },
  {
    path: '/activo-fijo/depreciacion',
    summary: 'Aquí se genera la depreciación de cada mes con su partida contable, y se consultan los meses ya generados.',
    tasks: [
      {
        title: 'Generar la depreciación del mes',
        steps: [
          'Presione **Agregar** (`F2`). El sistema propone el mes que sigue.',
          'Revise la lista de activos y el total.',
          'Si algún activo tiene meses atrasados, marque **Poner al día** para aplicarlos también.',
          'Presione **Grabar** (`F10`) y confirme.',
        ],
        note: 'Se crea una sola partida con el total del mes.',
      },
      {
        title: 'Corregir una depreciación equivocada',
        steps: ['Abra el mes desde la lista.', 'Presione **Anular** (`F8`) y escriba el motivo. Su partida se anula también.', 'Corrija los activos y genere el mes de nuevo.'],
        note: 'Solo se anula el último mes generado. Para corregir uno anterior, anule primero los posteriores.',
      },
    ],
    fields: {
      'Mes a depreciar': 'Los meses se generan en orden, uno por uno.',
      'Fecha de la partida': 'Debe caer en el mes elegido. Lo normal es el último día.',
      'Saltar esos meses y seguir': 'Deja sin depreciar los meses que faltan. Los activos terminarán de depreciarse más tarde.',
      Motivo: 'Por qué se anula. Queda guardado en la depreciación.',
    },
    columns: {
      Cuota: 'Número de cuota de cada activo y cuántas tiene en total.',
      'Poner al día': 'Agrega las cuotas atrasadas de ese activo a la partida de este mes.',
    },
    tips: [
      'La última cuota toma los centavos que queden, para que el activo termine exactamente en su valor residual.',
      'El mes de Contabilidad debe estar abierto para generar y para anular.',
      'Los meses traídos del sistema anterior se consultan, pero no se anulan aquí.',
    ],
    questions: [
      { q: 'Dice que falta una cuenta. ¿Qué hago?', a: 'Abra la ficha del activo y complete sus cuentas de gasto y de depreciación acumulada. Luego vuelva a esta pantalla.' },
      { q: '¿Por qué un activo no aparece en la lista?', a: 'Porque ya terminó de depreciarse, está retirado, no se deprecia o empezó a usarse después del mes elegido.' },
    ],
    related: ['/activo-fijo/activos', '/activo-fijo/configuracion', '/activo-fijo/reportes/depreciaciones'],
  },
  {
    path: '/activo-fijo/clasificaciones',
    summary: 'Los tipos de bienes de la empresa, con las cuentas y los años de vida útil que se proponen al agregar un activo.',
    tasks: [
      { title: 'Agregar una clasificación', steps: ['Presione **Agregar** (`F2`).', 'Escriba el código, el nombre, los años y las cuentas.', 'Grabe con `F10`.'] },
    ],
    fields: {
      'Vida útil sugerida (años)': 'Se copia al activo nuevo. Se puede cambiar en cada activo.',
      'Cuenta del activo': 'Se propone en los activos nuevos de esta clasificación.',
      'Cuenta de depreciación acumulada': 'Se propone en los activos nuevos de esta clasificación.',
      'Cuenta de gasto por depreciación': 'Se propone en los activos nuevos de esta clasificación.',
      'Cuenta de pérdida': 'Se propone en los activos nuevos de esta clasificación.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Cambiar las cuentas aquí no cambia los activos que ya existen.', DESACTIVA],
    related: ['/activo-fijo/activos'],
  },
  {
    path: '/activo-fijo/areas',
    summary: 'Los lugares donde están los activos: oficinas, plantas, sucursales. Sirven para ordenar los reportes.',
    tasks: [{ title: 'Agregar un área', steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre, y grabe con `F10`.'] }],
    fields: { 'Mostrar inactivos': INACTIVOS },
    tips: ['El área no es el centro de costo contable: ese se elige aparte en la ficha del activo.', DESACTIVA],
    related: ['/activo-fijo/activos'],
  },
  {
    path: '/activo-fijo/responsables',
    summary: 'Las personas a cargo de los activos de la empresa.',
    tasks: [{ title: 'Agregar un responsable', steps: ['Presione **Agregar** (`F2`).', 'Escriba el código y el nombre, y grabe con `F10`.'] }],
    fields: { 'Mostrar inactivos': INACTIVOS },
    tips: ['Para saber qué activos tiene una persona, use el **Listado de activos** agrupado por responsable.', DESACTIVA],
    related: ['/activo-fijo/activos', '/activo-fijo/reportes/listado'],
  },
  {
    path: '/activo-fijo/configuracion',
    summary: 'Cómo se contabiliza la depreciación en esta empresa. Cada cambio se guarda al momento.',
    fields: {
      'Contabilizar la depreciación': 'Crea la partida al generar cada mes. Sin la marca, solo se guardan las cuotas.',
      'Tipo de partida para la depreciación': 'Tipo con el que se numera la partida. Es obligatorio para contabilizar.',
      'Detalle de la partida': 'Un renglón por cuenta da una partida corta. Dos renglones por activo es como lo hacía el sistema anterior.',
      'Depreciar el mes en que se retira un activo': 'Con la marca, el mes del retiro todavía se deprecia completo.',
    },
    tips: ['Los cambios valen para las depreciaciones que se generen después.'],
    related: ['/activo-fijo/depreciacion', '/contabilidad/tipos-partida'],
  },
  {
    path: '/activo-fijo/reportes/listado',
    summary: 'Los activos de la empresa a una fecha, con su ubicación, responsable, cuentas y valor de compra.',
    tasks: [{ title: 'Ver los activos de una persona o de una cuenta', steps: ['En **Agrupar por** elija Responsable o Cuenta contable del activo.', 'Presione **Imprimir** (`F9`), **PDF** o **Excel**.'] }],
    fields: FILTROS,
    related: ['/activo-fijo/reportes/cuadro'],
  },
  {
    path: '/activo-fijo/reportes/cuadro',
    summary: 'Cuánto costó cada activo, cuánto se ha depreciado y cuánto vale en libros a una fecha.',
    fields: FILTROS,
    columns: {
      'A depreciar': 'Valor de compra menos valor residual.',
      'Valor en libros': 'Valor de compra menos depreciación acumulada a la fecha.',
    },
    related: ['/activo-fijo/reportes/conciliacion', '/activo-fijo/reportes/listado'],
  },
  {
    path: '/activo-fijo/reportes/depreciaciones',
    summary: 'Las cuotas aplicadas entre dos meses, con su partida y sus cuentas.',
    fields: {
      Desde: 'Primer mes que incluye el reporte.',
      Hasta: 'Último mes que incluye el reporte.',
      Presentación: 'Detallado: una línea por activo y mes. Resumido: una línea por activo con su total.',
    },
    related: ['/activo-fijo/depreciacion'],
  },
  {
    path: '/activo-fijo/reportes/conciliacion',
    summary: 'Compara, cuenta por cuenta, lo que dice Activo fijo con el saldo de Contabilidad a una fecha.',
    fields: { Al: 'Fecha de la comparación. Lo normal es el último día de un mes ya depreciado.' },
    columns: { Diferencia: 'Activo fijo menos Contabilidad. Debe ser cero; si no, sale resaltada.' },
    questions: [
      { q: 'Hay una diferencia. ¿Dónde busco?', a: 'En partidas hechas a mano en esa cuenta, compras de activos que no se agregaron aquí y retiros o ventas sin su partida contable.' },
    ],
    related: ['/activo-fijo/reportes/cuadro', '/contabilidad/reportes/mayor'],
  },
]
