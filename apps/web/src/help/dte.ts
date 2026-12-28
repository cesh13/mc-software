import type { ScreenHelp } from './types'

export const dteHelp: ScreenHelp[] = [
  {
    path: '/dte/documentos',
    summary: 'Los documentos electrónicos y lo que contestó Hacienda de cada uno.',
    tasks: [
      { title: 'Revisar lo que falta', steps: ['Si aparece el aviso amarillo, presione **Verlos**.', 'Haga clic en cada documento para ver el motivo.'], note: 'Hágalo todos los días. Los rechazados se corrigen en las 24 horas siguientes.' },
      { title: 'Enviar otra vez un documento', steps: ['Abra el documento.', 'Presione **Enviar ahora**.'], note: 'El sistema también reintenta solo.' },
      { title: 'Descargar el archivo para el cliente', steps: ['Abra el documento.', 'Presione **Descargar JSON**.'] },
      { title: 'Buscar números saltados', steps: ['Presione **Revisar numeración**.', 'Elija el año.'] },
    ],
    fields: { Mes: 'Mes de los documentos que se ven.', Estado: 'En qué va cada documento con Hacienda.', 'Tipo de documento': 'Muestra solo un tipo.', 'Cliente, control o código': 'Busca entre los documentos de la lista.', Año: 'La numeración empieza de nuevo cada año.' },
    columns: { 'Número de control': 'El que empieza con DTE-.', 'Invalidar hasta': 'Último día en que Hacienda acepta que se anule.' },
    buttons: { 'Consultar en Hacienda': 'Pregunta si recibió un documento que se quedó sin respuesta.', 'Volver a invalidar': 'Repite una invalidación que Hacienda rechazó.' },
    questions: [
      { q: '¿Qué hago si el documento dice "Enviado, sin respuesta"?', a: 'Nada por lo general: el sistema vuelve a preguntar. Si tiene prisa, abra el documento y presione **Consultar en Hacienda**.' },
      { q: '¿Qué es el ambiente simulado?', a: 'Una forma de practicar. No se envía nada a Hacienda y los documentos no tienen validez fiscal.' },
    ],
    related: ['/ventas/documentos', '/dte/establecimientos'],
  },
  {
    path: '/dte/establecimientos',
    summary: 'Los establecimientos y puntos de venta registrados en Hacienda, su numeración y sus contingencias.',
    tasks: [
      { title: 'Agregar un establecimiento', steps: ['Presione **Agregar** (`F2`).', 'Escriba los códigos que tiene registrados en Hacienda, el nombre y la dirección.', 'Grabe con `F10`.', 'Cree sus series en **Series**.'] },
      { title: 'Seguir la numeración de otro programa', steps: ['En la columna **Numeración** presione **Ver**.', 'Escriba el último número de control que usó este año y presione **Grabar**.'], note: 'Hágalo antes de emitir el primer documento en producción.' },
      { title: 'Facturar sin internet', steps: ['En el establecimiento presione **Entrar** y elija la causa.', 'Siga facturando con normalidad.', 'Cuando vuelva el servicio presione **Salir**. El sistema informa a Hacienda y envía los documentos.'], note: 'Hay 24 horas para informar la contingencia y 72 para enviar los documentos, contadas desde que termina.' },
    ],
    fields: {
      'Código del establecimiento': 'Una letra y tres números: **M** casa matriz, **S** sucursal, **B** bodega, **P** predio. Por ejemplo, M001.',
      'Código del punto de venta': 'La letra P y tres números. Por ejemplo, P001.', Nombre: 'Por ejemplo, Casa matriz.', Teléfono: 'Vacío: el de la ficha fiscal.', Dirección: 'Vacía: la de la ficha fiscal.',
      Causa: 'La lista es de Hacienda.', Detalle: 'Explicación opcional.', 'Motivo (obligatorio)': 'Explique qué pasó.',
    },
    related: ['/ventas/series', '/dte/configuracion'],
  },
  {
    path: '/dte/configuracion',
    summary: 'El ambiente de Hacienda, las credenciales, el responsable y los plazos.',
    tasks: [
      { title: 'Preparar la factura electrónica', steps: ['Complete la ficha fiscal en **Empresas**.', 'Agregue el establecimiento y sus series.', 'Escriba el responsable y grábelo.', 'Practique en el ambiente simulado.', 'Guarde las credenciales y pase primero al ambiente de pruebas de Hacienda.', 'Cambie a producción cuando Hacienda lo autorice.'] },
    ],
    fields: {
      Ambiente: '**Simulado** es para practicar. **Pruebas** envía al ambiente de pruebas de Hacienda. **Producción** emite documentos con validez fiscal.',
      'Correlativo del número de control': 'Cómo se cuentan los documentos. Uno por punto de venta y tipo requiere una resolución de Hacienda.',
      'Segundos de espera al facturar': 'Cuánto espera la pantalla la respuesta. Si pasa ese tiempo, el envío sigue solo.',
      'Meses para facturas y exportaciones': 'Plazo que da Hacienda para invalidarlas.',
      'Días hábiles del mes siguiente para créditos fiscales y notas': 'Plazo que da Hacienda para invalidarlos.',
      'Nombre del responsable': 'Persona que responde ante Hacienda por las invalidaciones y contingencias.', Documento: 'Tipo de documento del responsable.', 'No. de documento': 'Número del documento del responsable.',
      'Credenciales para': 'Cada ambiente tiene las suyas.', 'Usuario de la API': 'El que da Hacienda, por lo general el NIT.', 'Contraseña de la API': 'La que creó en el portal de Hacienda.',
      'Certificado de firma': 'Archivo .crt que se descarga del portal de Hacienda.', 'Contraseña del certificado': 'La de la llave privada, creada al generar el certificado.',
    },
    tips: ['Las contraseñas y el certificado se guardan cifrados y no se vuelven a mostrar.', 'Antes de pasar a producción, indique el último número de control en **Establecimientos**.'],
    related: ['/empresas', '/dte/establecimientos'],
  },
]
