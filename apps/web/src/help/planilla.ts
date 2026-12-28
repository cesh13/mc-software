import type { ScreenHelp } from './types'

const PAGO = 'Día en que se entrega el pago. Decide qué valores de ley se usan en aguinaldos y liquidaciones.'
const NOVEDAD: Record<string, string> = {
  'Qué se agrega': '**Horas extras**, un **ingreso o descuento** de una sola vez, o las **horas trabajadas** de quien gana por hora.',
  'Clase de hora extra': 'Dice cuántas veces se paga la hora normal. Los valores están en **Parámetros de ley**.',
  Horas: 'Cantidad de horas. Use punto para la fracción: `1.5` es hora y media.',
  Concepto: 'De la lista **Ingresos y descuentos**. Los que calcula el sistema, como ISSS o renta, no aparecen.',
  Motivo: 'Queda guardado en la bitácora con su usuario y la fecha.',
}
const PASOS_FINALES = [
  'Presione **Calcular** y revise los montos. Al elegir un empleado se ve cómo se llegó a su líquido.',
  'Si algo no está bien, corríjalo donde corresponda y presione **Calcular de nuevo**.',
  'Presione **Cerrar planilla**.',
  'Presione **Generar partida**, revise la partida contable y confirme.',
]

export const planillaHelp: ScreenHelp[] = [
  {
    path: '/planilla/planillas',
    summary: 'Aquí se calcula y se cierra la planilla de cada quincena o del mes. El sistema reúne sueldos, ausencias, vacaciones, préstamos y descuentos de ley.',
    tasks: [
      {
        title: 'Hacer la planilla de una quincena',
        steps: [
          'Presione **Agregar** (`F2`), elija la quincena, el mes y la fecha de pago, y presione **Generar** (`F10`).',
          'Con **Agregar novedad** escriba lo que cambia solo esta vez: horas extras, bonos o descuentos.',
          ...PASOS_FINALES,
        ],
        note: 'La primera quincena debe estar cerrada antes de calcular la segunda, porque el límite del ISSS es por mes.',
      },
      {
        title: 'Imprimir la planilla y las boletas de pago',
        steps: ['Abra la planilla desde la lista.', 'Presione **Imprimir** (`F9`) para la planilla, o **Boletas de pago** para los recibos con firma.', 'También puede bajarla con **PDF** o **Excel**.'],
      },
      {
        title: 'Corregir una planilla cerrada',
        steps: ['Abra la planilla y presione **Reabrir**.', 'Escriba el motivo.', 'Haga la corrección, calcule y cierre de nuevo.', 'Si tenía partida contable, genérela otra vez.'],
        note: 'Si hay una planilla posterior ya cerrada, primero hay que reabrir esa.',
      },
    ],
    fields: {
      Año: 'Año de las planillas.',
      'Planilla de': 'Los empleados quincenales salen en la 1.ª y la 2.ª quincena. **Mes completo** es para quienes reciben un solo pago al mes.',
      Mes: 'Mes que se paga.',
      'Fecha de pago': 'Día en que se entrega el pago. Sale en las boletas.',
      ...NOVEDAD,
    },
    columns: { Estado: '**Borrador**: falta calcular. **Calculada**: falta cerrar. **Cerrada**: ya no cambia. **Anulada**: no cuenta.' },
    buttons: {
      'Calcular de nuevo': 'Vuelve a calcular con los datos de este momento.',
      'Cerrar planilla': 'Deja la planilla fija. Sus montos cuentan para las siguientes.',
      'Generar partida': 'Muestra la partida contable y, si está bien, la registra en Contabilidad.',
    },
    tips: [
      'Los sueldos, ausencias, vacaciones y descuentos fijos entran solos: no hay que digitarlos en la planilla.',
      'En junio y diciembre se recalcula la renta de todo el año, si así está en **Parámetros de ley**.',
      'Los montos solo los ve quien tiene el permiso para ver sueldos.',
    ],
    related: ['/planilla/empleados', '/planilla/ausencias', '/planilla/descuentos', '/planilla/parametros'],
  },
  {
    path: '/planilla/aguinaldo',
    summary: 'Calcula el aguinaldo de todos los empleados según los años que tienen al 12 de diciembre. A quien no ha cumplido un año le calcula la parte proporcional.',
    tasks: [
      { title: 'Generar el aguinaldo', steps: ['Presione **Agregar** (`F2`), revise el año y la fecha de pago, y presione **Generar** (`F10`).', ...PASOS_FINALES] },
      {
        title: 'Pagarle a alguien un monto distinto',
        steps: ['Presione **Agregar novedad** y elija al empleado.', 'Elija el concepto Aguinaldo y escriba el monto.', 'Presione **Calcular de nuevo**: el monto escrito reemplaza al calculado.'],
      },
    ],
    fields: { Año: 'Año del aguinaldo.', 'Fecha de pago': PAGO, ...NOVEDAD },
    tips: [
      'Solo lo que pasa del monto exento paga renta. Ese monto está en **Parámetros de ley**.',
      'No salen quienes tienen marcado **No recibe aguinaldo** ni quienes prestan servicios sin contrato laboral.',
    ],
    related: ['/planilla/parametros', '/planilla/empleados'],
  },
  {
    path: '/planilla/liquidaciones',
    summary: 'Calcula el último pago de un empleado que se retira: días pendientes, indemnización o prestación por renuncia, vacación y aguinaldo proporcionales.',
    tasks: [
      {
        title: 'Liquidar a un empleado',
        steps: ['Presione **Agregar** (`F2`), elija al empleado, el motivo y su último día de trabajo.', 'Escriba los días de sueldo que todavía no se le han pagado y presione **Generar** (`F10`).', ...PASOS_FINALES],
        note: 'Al cerrar la liquidación el empleado queda retirado y ya no sale en las planillas siguientes.',
      },
    ],
    fields: {
      Año: 'Año de las liquidaciones.',
      'Motivo del retiro': 'Decide la prestación. El despido sin causa lleva indemnización; la renuncia, prestación si tiene los años mínimos. Los demás motivos no llevan ninguna de las dos.',
      'Último día de trabajo': 'Hasta este día se cuentan el tiempo de servicio, la vacación y el aguinaldo.',
      'Fecha de pago': PAGO,
      'Días de sueldo pendientes': 'Días trabajados que no salieron en ninguna planilla.',
      'Vacación pendiente desde': 'Día desde el que se le debe vacación. Vacío, el sistema usa el día siguiente a su última vacación registrada, o su fecha de ingreso.',
      'Pagar vacación proporcional': 'Quítelo si no le corresponde.',
      'Pagar aguinaldo proporcional': 'Quítelo si no le corresponde.',
      'Descontar saldo de préstamos': 'Descuenta de una vez lo que falta de los descuentos que tienen un total.',
      ...NOVEDAD,
    },
    tips: ['Si no registró las vacaciones anteriores, escriba **Vacación pendiente desde**. De lo contrario se cuentan todos los años de servicio.', 'Revise los días por año y los topes en **Parámetros de ley** antes de pagar.'],
    related: ['/planilla/vacaciones', '/planilla/descuentos', '/planilla/parametros'],
  },
  {
    path: '/planilla/reportes/descuentos-ley',
    summary: 'Lo que se descontó a cada empleado de ISSS, AFP y renta, y lo que aporta la empresa, en uno o varios meses.',
    tasks: [{ title: 'Ver un mes o un rango', steps: ['Elija el mes inicial y el final.', 'Use **Imprimir** (`F9`), **PDF** o **Excel**.'] }],
    fields: { 'Desde el mes': 'Primer mes del reporte.', 'Hasta el mes': 'Último mes del reporte. Es también su mes de trabajo.' },
    tips: ['Solo cuenta planillas, aguinaldos y liquidaciones **cerradas**.'],
    related: ['/planilla/archivos', '/planilla/planillas'],
  },
  {
    path: '/planilla/archivos',
    summary: 'Genera los archivos para el portal de la Planilla Única, para la renta y para el banco, con lo que ya está cerrado.',
    tasks: [
      { title: 'Generar un archivo del mes', steps: ['Elija el mes.', 'Presione **Generar archivo** en el que necesita. Se guarda en sus descargas.', 'Lea los avisos que aparecen abajo y complete lo que falte.'] },
      { title: 'Generar el archivo del banco', steps: ['Elija la planilla cerrada.', 'Presione **Generar archivo**.'], note: 'Lleva cuenta, nombre, líquido, concepto y correo. Si su banco pide otro orden, hay que acomodarlo antes de subirlo.' },
    ],
    fields: { Mes: 'Mes de los archivos. El informe anual usa el año.', Planilla: 'Planilla, aguinaldo o liquidación cerrada que se va a depositar.' },
    tips: ['Compare el primer archivo con uno que ya haya presentado antes de usarlo.', 'Cada archivo generado queda en la bitácora.', 'Abrir y guardar el archivo en Excel puede quitar ceros a la izquierda.'],
    related: ['/planilla/reportes/descuentos-ley', '/planilla/cuentas'],
  },
]
