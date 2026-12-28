import type { ScreenHelp } from './types'

const CATALOGO = '**Eliminar** no borra: lo desactiva para que no se use de nuevo.'
const INACTIVOS = 'Muestra también los desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.'
const ANULADOS = 'Muestra también los anulados, tachados.'

export const planillaRegistrosHelp: ScreenHelp[] = [
  {
    path: '/planilla/empleados',
    summary: 'Los datos de cada empleado y el historial de sus sueldos. De aquí toma la planilla a quién y cuánto pagar.',
    tasks: [
      { title: 'Agregar un empleado', steps: ['Presione **Agregar** (`F2`) y complete sus datos.', 'Grabe con `F10`.', 'En la ventana que se abre, escriba su sueldo y desde cuándo rige.'] },
      { title: 'Registrar un aumento', steps: ['En la fila del empleado presione **Sueldos**.', 'Escriba la fecha desde la que rige, el nuevo salario y el motivo.', 'Presione **Agregar sueldo**.'], note: 'El sueldo anterior se conserva. Cada planilla usa el que regía al final de su período.' },
      { title: 'Retirar a un empleado', steps: ['Use **Liquidaciones** para calcularle su último pago. Al cerrarla queda retirado.'] },
    ],
    fields: {
      'Tipo de documento': 'El documento que se reporta en la Planilla Única.',
      NIT: 'Solo si no usa el DUI como NIT.',
      'Fecha de ingreso': 'Desde este día se le paga y se cuenta su antigüedad.',
      Departamento: 'Decide el centro de costo de su sueldo en la partida contable.',
      'Forma de salario': '**Mensual**: se le paga por días. **Por hora**: se le paga por las horas que se digitan; si no se digita ninguna, por días completos.',
      'Se le paga': 'Quincenal sale en las dos quincenas. Mensual sale en la planilla de mes completo.',
      'Servicios sin contrato laboral': 'Solo se le retiene el porcentaje fijo de renta. No lleva ISSS, AFP ni aguinaldo.',
      AFP: 'Institución de pensiones. Con **Ninguna** no se le descuenta.',
      NUP: 'Número único previsional.',
      'No descontar ISSS': 'Para quien no cotiza al ISSS.',
      'Sin recálculo de renta': 'En junio y diciembre se le retiene como en cualquier quincena.',
      'No recibe aguinaldo': 'No aparece al generar el aguinaldo.',
      'Tiene cuota alimenticia': 'Retiene el porcentaje de ley del aguinaldo y de la liquidación. La cuota de cada mes se registra en **Descuentos y préstamos**.',
      'No domiciliado en El Salvador': 'En servicios sin contrato laboral usa el porcentaje para no domiciliados.',
      'Vigente desde': 'Primer día en que rige este sueldo.',
      'Ingreso gravado': 'Lo ganado en el año, ya sin ISSS ni AFP.',
      'Renta retenida': 'Renta que ya se le retuvo en ese año.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: ['Si empieza a usar la planilla a medio año, registre la renta acumulada de cada empleado en **Sueldos**. Sin ella, el recálculo de junio o diciembre sale mal.', 'El sueldo y la cuenta bancaria solo los ve quien tiene permiso.'],
    related: ['/planilla/liquidaciones', '/planilla/departamentos', '/planilla/puestos'],
  },
  {
    path: '/planilla/descuentos',
    summary: 'Préstamos, cuotas de cooperativa, cuota alimenticia y cualquier descuento o ingreso que se repite. Se aplican solos en cada planilla.',
    tasks: [
      { title: 'Registrar un préstamo', steps: ['Presione **Agregar** (`F2`), elija al empleado y el concepto Préstamos.', 'Escriba la cuota y el total a descontar.', 'Elija cuándo se aplica y desde qué fecha, y grabe con `F10`.'], note: 'Se deja de descontar solo cuando el saldo llega a cero.' },
      { title: 'Detener un descuento', steps: ['Elija la línea.', 'Presione **Anular** (`F8`).'], note: 'Para volver a usarlo, marque **Mostrar anulados**, elíjalo y presione **Reactivar**.' },
    ],
    fields: {
      Concepto: 'De la lista **Ingresos y descuentos**.',
      'Cuota o monto': 'Lo que se aplica cada vez.',
      'Total a descontar': 'Monto completo del préstamo. En cero, el descuento sigue hasta que lo anule o llegue la fecha **Hasta**.',
      'Cuándo se aplica': 'En cada planilla, en una sola quincena del mes o una sola vez.',
      Referencia: 'Texto que sale junto al descuento, por ejemplo el número del préstamo.',
      'Mostrar anulados': ANULADOS,
    },
    columns: { Aplicado: 'Lo descontado en planillas cerradas.', Saldo: 'Lo que falta por descontar.' },
    related: ['/planilla/conceptos', '/planilla/planillas'],
  },
  {
    path: '/planilla/ausencias',
    summary: 'Incapacidades, permisos, faltas, suspensiones y llegadas tarde. La planilla las toma según sus fechas.',
    tasks: [
      { title: 'Registrar una incapacidad', steps: ['Presione **Agregar** (`F2`), elija al empleado y la clase Incapacidad.', 'Escriba el primer y el último día, y grabe con `F10`.'], note: 'Los primeros días los paga la empresa en el porcentaje de **Parámetros de ley**. Los demás los paga el ISSS.' },
    ],
    fields: {
      Clase: '**Permiso con pago** no descuenta nada. **Llegada tarde** descuenta los minutos. Las demás descuentan los días completos.',
      'Minutos tarde': 'Total de minutos de ese día.',
      'Mostrar anulados': ANULADOS,
    },
    tips: ['Si la planilla de esas fechas ya está cerrada, hay que reabrirla para que la ausencia cuente.'],
    related: ['/planilla/planillas', '/planilla/parametros'],
  },
  {
    path: '/planilla/vacaciones',
    summary: 'Las vacaciones de cada empleado. El salario de esos días y su prima se pagan completos en la planilla donde empieza la vacación.',
    tasks: [{ title: 'Registrar una vacación', steps: ['Presione **Agregar** (`F2`) y elija al empleado.', 'Escriba el año de trabajo que se le paga y el primer día de vacación.', 'Grabe con `F10`.'] }],
    fields: {
      'Año trabajado desde': 'Primer día del año de servicio que da derecho a esta vacación.',
      'Año trabajado hasta': 'Último día de ese año de servicio.',
      'Primer día de vacación': 'Decide en qué planilla se paga.',
      Días: 'Días seguidos de vacación. Lo normal son 15.',
      'Mostrar anulados': ANULADOS,
    },
    tips: ['Los días de vacación no se pagan otra vez como sueldo.', 'Una vacación ya pagada no se puede anular sin reabrir su planilla.'],
    related: ['/planilla/planillas', '/planilla/parametros'],
  },
  {
    path: '/planilla/parametros',
    summary: 'Los porcentajes, tablas y topes de ley que usa el cálculo, con la fecha desde la que rigen. El contador los revisa y los confirma aquí.',
    tasks: [
      { title: 'Empezar a usar la planilla', steps: ['Presione **Cargar valores iniciales**.', 'Compare cada valor con el decreto vigente.', 'Presione **Confirmar** en los que estén bien y **Modificar** en los que no.'] },
      { title: 'Registrar un cambio de ley', steps: ['En el parámetro que cambió presione **Nueva vigencia**.', 'Escriba la fecha desde la que rige, el decreto y los valores nuevos.', 'Grabe con `F10` y confírmelo.'], note: 'No modifique el valor anterior: las planillas de esas fechas lo siguen necesitando.' },
    ],
    fields: {
      'Vigente desde': 'Las planillas que terminan en esta fecha o después usan este valor.',
      'Decreto o fuente': 'De dónde salió el valor.',
      'Salario máximo al mes': 'Lo que pase de este monto no cotiza. Vacío es sin límite.',
      'Desde cuántos trabajadores': 'Con menos empleados activos no se calcula.',
      'Exento de renta hasta': 'Aguinaldo que no paga renta en el año.',
      'Fecha de corte (mes-día)': 'Día hasta el que se cuenta la antigüedad, por ejemplo `12-12`.',
    },
    tips: ['Mientras un valor esté **sin confirmar** se usa, pero la planilla lo avisa.', 'Los tramos de renta deben ir seguidos: cada uno empieza un centavo después del anterior.'],
    related: ['/planilla/planillas'],
  },
  {
    path: '/planilla/conceptos',
    summary: 'La lista de ingresos y descuentos que pueden salir en una planilla, y cuáles cuentan para ISSS, AFP y renta.',
    tasks: [{ title: 'Agregar un ingreso o descuento propio', steps: ['Presione **Agregar** (`F2`) y escriba código y nombre.', 'Elija si es ingreso o descuento.', 'Marque para qué cuenta y grabe con `F10`.', 'Asígnele su cuenta en **Cuentas contables**.'] }],
    fields: {
      Clase: 'Ingreso suma al pago; descuento lo baja. No se puede cambiar después.',
      'Cuenta para ISSS': 'En un ingreso, suma a la base del ISSS. En un descuento, la baja.',
      'Cuenta para AFP': 'En un ingreso, suma a la base de la AFP. En un descuento, la baja.',
      'Cuenta para renta': 'En un ingreso, suma a la base de la renta. En un descuento, la baja.',
      'Mostrar inactivos': INACTIVOS,
    },
    tips: [CATALOGO, 'Los que dicen **Lo calcula el sistema** no se pueden desactivar.'],
    related: ['/planilla/cuentas', '/planilla/descuentos'],
  },
  {
    path: '/planilla/departamentos',
    summary: 'Los departamentos de la empresa. Cada uno puede tener su centro de costo para la partida contable.',
    fields: { 'Centro de costo': 'A este centro va el sueldo de sus empleados. Se crean en Contabilidad.', 'Mostrar inactivos': INACTIVOS },
    tips: [CATALOGO], related: ['/planilla/empleados', '/planilla/cuentas'],
  },
  {
    path: '/planilla/puestos',
    summary: 'Los puestos o cargos que se eligen en la ficha del empleado. Salen en la boleta de pago.',
    fields: { 'Mostrar inactivos': INACTIVOS },
    tips: [CATALOGO], related: ['/planilla/empleados'],
  },
  {
    path: '/planilla/cuentas',
    summary: 'A qué cuenta contable va cada ingreso, descuento y aporte. Con esto se arma sola la partida de la planilla.',
    tasks: [
      { title: 'Preparar la partida', steps: ['Elija el tipo de partida y la cuenta del líquido a pagar.', 'En cada concepto escriba su cuenta. Los ingresos llevan cargo, los descuentos abono y los aportes de la empresa las dos.', 'Si un centro de costo usa otras cuentas, elíjalo en **Cuentas para** y escriba solo las que cambian.'] },
    ],
    fields: {
      'Tipo de partida': 'Con este tipo y su correlativo se registran las partidas de planilla.',
      'Cuenta del líquido a pagar': 'Sueldos por pagar, o la cuenta de banco si paga el mismo día.',
      'Número patronal del ISSS': 'Sale en el archivo de la Planilla Única.',
      'Centro de trabajo del ISSS': 'Código del centro de trabajo. Lo normal es `001`.',
      'Cuentas para': 'Las cuentas generales, o las de un centro de costo en particular.',
    },
    tips: ['La partida lleva totales por cuenta y centro de costo. Nunca lleva nombres ni sueldos de empleados.'],
    related: ['/planilla/planillas', '/planilla/conceptos'],
  },
]
