import { ivaReportesHelp } from './iva-reportes'
import type { ScreenHelp } from './types'

const DTE_FIELDS = {
  'Clase de documento': 'Cómo se emitió: en papel de imprenta, por formulario único o como documento tributario electrónico (DTE).',
  'Número de control': 'El que empieza con DTE-, impreso en el documento electrónico.',
  'Código de generación': 'Los 36 caracteres que identifican al documento electrónico. No se puede repetir.',
  'Sello de recepción': 'El que devuelve Hacienda al recibir el documento electrónico.',
  'No. de resolución': 'Número de la resolución con que Hacienda autorizó la numeración, impreso en el documento.',
  'No. de serie': 'Serie impresa en el documento de papel.',
  'Mes de trabajo': 'Mes del libro que se está viendo. Es el mismo en todas las pantallas.',
}
const CLASS_FIELDS = {
  'Tipo de operación': 'Si la compra es gravada, no gravada o mixta. En **(automático)** el sistema lo decide por los montos.',
  Clasificación: 'Si es **costo** (mercadería o producción) o **gasto**. Hacienda lo pide en el archivo de compras.',
  Sector: 'Actividad de la empresa para la que se hizo la compra.',
  'Tipo de costo/gasto': 'Detalle del costo o del gasto, según la lista de Hacienda.',
}
const WITHHOLDING = {
  'No. comprobante de retención': 'Número del comprobante de retención de IVA que respalda el monto retenido. Al escribirlo se piden su serie, resolución y fecha.',
}
const EDIT = {
  title: 'Corregir o anular un documento',
  steps: ['Elija el documento en la lista.', 'Presione **Modificar** (`F4`), cambie lo necesario y grabe con `F10`.', 'Para quitarlo del libro use **Anular** (`F8`) y escriba el motivo.'],
  note: 'Los documentos que vienen de otro módulo se corrigen en ese módulo.',
}
const READ_JSON = {
  title: 'Registrar un documento electrónico sin digitarlo',
  steps: ['Presione **Agregar** (`F2`).', 'Presione **Leer JSON…** y elija el archivo que le enviaron.', 'Revise los datos y grabe con `F10`.'],
}

export const ivaHelp: ScreenHelp[] = [
  {
    path: '/iva/compras',
    summary: 'Los documentos que forman el libro de compras: créditos fiscales, notas de crédito y débito, e importaciones.',
    tasks: [
      {
        title: 'Registrar una compra',
        steps: [
          'Presione **Agregar** (`F2`).', 'Escriba el número del documento y la fecha.', 'Busque al proveedor por nombre, NRC o NIT.',
          'Escriba el monto en **Gravadas**: el IVA, la percepción y la retención se calculan solos y se pueden corregir.', 'Elija la clasificación y grabe con `F10`.',
        ],
      },
      READ_JSON, EDIT,
    ],
    fields: {
      ...DTE_FIELDS, ...CLASS_FIELDS, ...WITHHOLDING,
      Exentas: 'Compras que no pagan IVA. A la izquierda las internas, a la derecha las importaciones.',
      Gravadas: 'Monto sin IVA. A la izquierda las internas, a la derecha las importaciones.',
      Cotrans: 'Contribución al transporte incluida en la compra de combustible.',
      Fovial: 'Contribución al fondo vial incluida en la compra de combustible.',
      'IVA percibido': 'El 1 % que cobra un proveedor gran contribuyente. Suma al total.',
      'IVA retenido': 'El 1 % que retiene la empresa si es gran contribuyente. No cambia el total.',
      '13 % Retención': 'Cuando la empresa retuvo todo el IVA de la compra.',
      'Anticipo a cuenta': 'El 2 % que le cobraron por adelantado, por ejemplo al recibir pagos con tarjeta.',
      'Buscar proveedor': 'Al elegirlo se llenan su nombre y sus números. Si no está registrado, puede escribirlos a mano.',
    },
    tips: [
      'Una nota de crédito se escribe en positivo; el libro la resta solo.',
      'Una compra puede registrarse hasta tres meses después de su fecha. Más tarde, solo con un permiso especial.',
      'Si repite un documento, el sistema avisa en qué mes está.',
    ],
    questions: [{ q: '¿Por qué no me deja modificar?', a: 'El mes está cerrado, o el documento viene de otro módulo. El aviso en la pantalla lo dice.' }],
    related: ['/iva/clasificar', '/iva/subir', '/iva/reportes/libro-compras'],
  },
  {
    path: '/iva/excluidos',
    summary: 'Compras a personas que no están inscritas en el IVA, con factura de sujeto excluido.',
    tasks: [{
      title: 'Registrar una compra a un excluido',
      steps: ['Presione **Agregar** (`F2`).', 'Escriba el nombre y el DUI o NIT de la persona.', 'Escriba el monto en **Compra excluida**. La renta se calcula sola.', 'Grabe con `F10`.'],
    }, EDIT],
    fields: {
      ...DTE_FIELDS, ...CLASS_FIELDS,
      Renta: 'Renta retenida a la persona. Bórrela si no corresponde retener.', 'IVA retenido (13 %)': 'Solo si la empresa retuvo el IVA de esta compra.',
      'Código de ingreso': 'Clase de pago, para el informe de renta. Los códigos se agregan en Configuración.',
    },
    related: ['/iva/renta', '/iva/reportes/libro-compras'],
  },
  {
    path: '/iva/ventas-contribuyentes',
    summary: 'Ventas a clientes inscritos en el IVA: créditos fiscales, notas de crédito y notas de débito.',
    tasks: [{
      title: 'Registrar una venta',
      steps: ['Presione **Agregar** (`F2`).', 'Escriba el número y la fecha.', 'Busque al cliente.', 'Escriba el monto sin IVA en **Venta gravada** y grabe con `F10`.'],
    }, READ_JSON, EDIT],
    fields: {
      ...DTE_FIELDS, ...WITHHOLDING,
      'IVA percibido': 'El 1 % que cobra la empresa si es gran contribuyente. Suma al total.',
      'IVA retenido': 'El 1 % que retuvo un cliente gran contribuyente. No cambia el total.',
      'Anticipo a cuenta': 'El 2 % que la empresa cobró por adelantado a este cliente. Solo si es agente de percepción.',
      'Venta de terceros': 'Venta hecha por cuenta de alguien que no está domiciliado en el país.',
      'Tipo de ingreso': 'Actividad de donde viene la venta. En **(el habitual)** usa el de Configuración.',
    },
    tips: ['Las ventas del módulo de facturación llegan solas a este libro.', 'Una venta siempre va en el mes de su fecha.'],
    related: ['/iva/reportes/libro-contribuyentes'],
  },
  {
    path: '/iva/consumidor-final',
    summary: 'Facturas, tiquetes y exportaciones. Puede escribir un documento o un rango del mismo día.',
    tasks: [{
      title: 'Registrar las ventas del día',
      steps: ['Presione **Agregar** (`F2`).', 'Escriba el primer número en **No. Comprobante** y el último en **Al**.', 'Escriba el total vendido **con IVA** en **Brutas gravadas**.', 'Grabe con `F10`.'],
    }, EDIT],
    fields: {
      ...DTE_FIELDS, Al: 'Último número del rango del día. Déjelo vacío si es un solo documento.',
      'Brutas gravadas': 'Total cobrado con el IVA incluido.', 'No sujeta': 'Ventas que la ley no sujeta al IVA.',
      'Zona franca': 'Ventas a usuarios de zona franca o depósito para perfeccionamiento activo.',
    },
    tips: ['El IVA no se escribe: se calcula una vez sobre el total del mes, al pie del libro.'],
    related: ['/iva/reportes/libro-consumidor-final'],
  },
  {
    path: '/iva/renta',
    summary: 'Renta retenida por servicios a personas sin relación laboral.',
    tasks: [{ title: 'Registrar una retención', steps: ['Presione **Agregar** (`F2`).', 'Busque a la persona o escriba su nombre y NIT.', 'Escriba el monto en **Gravadas**; la renta se calcula sola.', 'Elija el código de ingreso y grabe con `F10`.'] }, EDIT],
    fields: { 'Código de ingreso': 'Clase de pago, para el informe de renta. Los códigos se agregan en Configuración.', Gravadas: 'Monto del pago sobre el que se retiene.' },
    tips: ['La renta de sujetos excluidos no se repite aquí: ya cuenta desde su compra.'],
    related: ['/iva/reportes/renta-anual', '/iva/excluidos'],
  },
  {
    path: '/iva/clasificar',
    summary: 'Completa la clasificación de muchas compras a la vez. Hacienda rechaza las que no la tienen.',
    tasks: [{ title: 'Clasificar varias compras', steps: ['Marque las compras parecidas.', 'Elija arriba la clasificación, el sector y el tipo de costo o gasto.', 'Presione **Aplicar**.'], note: 'Lo que deje en **(no cambiar)** queda como estaba.' }],
    fields: { ...CLASS_FIELDS, 'Solo las pendientes': 'Desmárquelo para ver también las compras ya clasificadas.' },
    tips: ['También sirve para compras que vienen de otros módulos.'],
    related: ['/iva/compras', '/iva/reportes/archivos'],
  },
  {
    path: '/iva/subir',
    summary: 'Registra muchos documentos de una vez, desde los archivos JSON o desde Excel.',
    tasks: [
      { title: 'Subir documentos electrónicos', steps: ['Elija el mes del libro.', 'Presione **Elegir archivos…** y seleccione todos los JSON.', 'Presione **Revisar** y lea las observaciones.', 'Presione **Grabar**.'] },
      { title: 'Pegar filas de Excel', steps: ['Elija el libro en **Qué va a subir**.', 'Ordene las columnas como se indica y copie las filas.', 'Péguelas, presione **Revisar** y luego **Grabar**.'] },
    ],
    fields: { 'Mes del libro': 'Mes en que entran las compras. Las ventas van siempre en el mes de su fecha.' },
    tips: ['Puede subir la misma carpeta otra vez: lo que ya estaba no se duplica.', 'Las filas con error no entran; las demás sí.'],
    related: ['/iva/compras', '/iva/ventas-contribuyentes'],
  },
  {
    path: '/iva/cambiar-registro',
    summary: 'Corrige el NRC, NIT o DUI equivocado en todos los documentos de un cliente o proveedor.',
    tasks: [{ title: 'Cambiar el número de registro', steps: ['Escriba el número equivocado.', 'Busque al cliente o proveedor correcto.', 'Presione **Ver qué cambia** y revise los meses.', 'Presione **Cambiar**.'] }],
    tips: ['No cambia documentos de meses cerrados ni los que vienen de otro módulo. Cada cambio queda en la bitácora.'],
    related: ['/terceros'],
  },
  ...ivaReportesHelp,
]
