import type { ScreenHelp } from './types'

const DESDE = 'Primer día que se incluye.'
const HASTA = 'Último día que se incluye.'

export const reportesBancosHelp: ScreenHelp[] = [
  {
    path: '/bancos/reportes/saldos',
    summary: 'El saldo de cada cuenta bancaria a una fecha, comparado con el de su cuenta contable.',
    fields: { Al: 'Se cuentan los movimientos hasta este día.' },
    columns: { Diferencia: 'Si no es cero, hay partidas hechas directamente en Contabilidad. Búsquelas en **Movimientos sin documento**.' },
    related: ['/bancos/sin-documento', '/bancos/reportes/disponibilidad'],
  },
  {
    path: '/bancos/reportes/libro-auxiliar',
    summary: 'Todos los movimientos de una cuenta bancaria, uno por uno, con el saldo después de cada uno.',
    fields: { 'Cuenta bancaria': 'Cuenta que se quiere consultar.', Desde: DESDE, Hasta: HASTA },
    columns: { Saldo: 'Saldo de la cuenta después del movimiento.' },
    related: ['/bancos/documentos', '/bancos/conciliacion'],
  },
  {
    path: '/bancos/reportes/disponibilidad',
    summary: 'Cuánto dinero hay para usar en cada cuenta: el saldo menos los cheques posfechados.',
    fields: { Desde: DESDE, Hasta: 'Día al que se calcula lo disponible.' },
    columns: { Posfechados: 'Cheques ya entregados que se pueden cobrar después de la fecha final.', Disponible: 'Saldo menos posfechados.' },
    tips: ['No aparecen las cuentas que no tienen marcada la opción **Incluir en la disponibilidad**.'],
    related: ['/bancos/cuentas', '/cuentas-por-pagar/reportes/programacion'],
  },
  {
    path: '/bancos/reportes/cheques',
    summary: 'Los cheques emitidos por fecha, en orden de número, incluidos los anulados.',
    fields: { 'Cuenta bancaria': 'Vacío muestra todas las cuentas.', Desde: DESDE, Hasta: HASTA, 'Solo posfechados': 'Muestra solo los que tienen fecha de cobro posterior.' },
    tips: ['El total no suma los anulados.'],
    related: ['/bancos/documentos'],
  },
  {
    path: '/bancos/reportes/flujo',
    summary: 'De dónde vino y en qué se gastó el dinero de los bancos, agrupado por cuenta contable.',
    fields: { 'Cuenta bancaria': 'Vacío suma todas las cuentas.', Desde: DESDE, Hasta: HASTA },
    related: ['/bancos/reportes/libro-auxiliar'],
  },
]
