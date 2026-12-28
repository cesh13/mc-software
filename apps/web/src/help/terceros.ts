import type { ScreenHelp } from './types'

export const tercerosHelp: ScreenHelp[] = [
  {
    path: '/terceros',
    summary: 'Una sola lista de clientes y proveedores. Una misma persona o empresa puede ser las dos cosas, así que solo se registra una vez.',
    tasks: [
      {
        title: 'Agregar un cliente o proveedor',
        steps: [
          'Búsquelo primero con `F3` para no repetirlo.',
          'Presione **Agregar** (`F2`).',
          'Complete el código y el nombre, y marque **Es cliente**, **Es proveedor** o ambos.',
          'Escriba el NRC, el NIT o el DUI si los tiene, y grabe con `F10`.',
        ],
      },
      {
        title: 'Buscar',
        steps: ['Presione `F3` y escriba el código, el nombre, el NRC o el NIT.', 'Use la lista de al lado para ver solo clientes o solo proveedores.'],
      },
    ],
    fields: {
      Código: 'Código con el que lo identifica la empresa, hasta 20 caracteres. No se puede repetir.',
      'Tipo de persona': 'Persona natural o persona jurídica (sociedad).',
      'Nombre o razón social': 'Nombre legal, como aparece en sus documentos fiscales.',
      'Nombre comercial': 'Nombre con el que se le conoce, si es distinto.',
      'Es cliente': 'Le vende a esta persona o empresa.',
      'Es proveedor': 'Le compra a esta persona o empresa. Solo los proveedores se ofrecen en las compras de inventario.',
      NRC: 'Número de Registro de Contribuyente de IVA. No se puede repetir entre los registros activos.',
      NIT: 'Número de Identificación Tributaria. No se puede repetir entre los registros activos.',
      DUI: 'Documento Único de Identidad, para personas naturales.',
      'Actividad económica': 'Código de la actividad en la lista de Hacienda. Escriba una palabra y elija de la lista. La factura electrónica lo exige en los créditos fiscales.',
      Departamento: 'De la dirección del cliente. Los créditos fiscales electrónicos lo exigen, igual que el municipio y el distrito.',
      Municipio: 'De la división vigente desde 2024.',
      Distrito: 'El antiguo municipio, dentro del municipio nuevo.',
      País: 'Solo para clientes del exterior. Lo pide la factura de exportación.',
      Correo: 'A dónde recibe sus documentos electrónicos.',
      'Es extranjero': 'Márquelo si no tiene documentos salvadoreños y anote su pasaporte u otro documento.',
      'Mostrar inactivos': 'Muestra también los desactivados, en gris. Elija uno y use **Reactivar** para volver a usarlo.',
    },
    tips: ['Debe marcar al menos una opción: cliente o proveedor.', '**Eliminar** no borra: lo desactiva para que no se use en documentos nuevos.'],
    related: ['/inventario/movimientos'],
  },
]
