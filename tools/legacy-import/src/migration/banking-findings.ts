import type { Finding } from '@accounting/shared'
import type { BankingImportReport } from '../banking/types.js'

// Findings of the importer of Bancos and Cuentas por pagar (docs/sistema/migracion.md).

const SAMPLE_LIMIT = 500
type Rule = Pick<Finding, 'severity' | 'title' | 'recommendation' | 'questionRef'>
const info = (title: string, recommendation: string): Rule => ({ severity: 'info', title, recommendation })
const decide = (title: string, recommendation: string): Rule => ({ severity: 'decidir', title, recommendation })

const RULES: Record<string, Rule> = {
  tabla_faltante: decide('Tablas de Bancos o Cuentas por pagar faltantes', 'Se importa sin ellas; confirmar que la copia está completa.'),
  cuenta_banco_sin_contable: decide('Cuentas bancarias cuya cuenta contable no existe', 'No se importaron, ni sus movimientos; corregir la cuenta contable y repetir.'),
  movimiento_sin_cuenta: decide('Movimientos de cuentas bancarias que no se importaron', 'No se importaron; revisar la cuenta bancaria.'),
  movimiento_sin_fecha: decide('Movimientos bancarios sin fecha', 'No se importaron; completar la fecha en el sistema anterior.'),
  varias_monedas: decide('Cuentas bancarias en monedas distintas', 'La plataforma trabaja en una sola moneda; decidir qué hacer con esas cuentas.'),
  tipo_sin_partida: decide('Operaciones bancarias cuyo tipo de partida no existe', 'Se les puso el primer tipo de partida; corregirlo en Bancos › Tipos de movimiento bancario.'),
  tipo_contradictorio: info('Operaciones bancarias mal clasificadas', 'La clase decía entrada y el sentido salida, o al revés; se importan como "otra" con su sentido.'),
  tipo_no_encontrado: decide('Movimientos con una operación que no está en el catálogo', 'Se creó una operación inactiva; decir a cuál corresponden.'),
  partida_no_encontrada: decide('Movimientos bancarios cuya partida no existe', 'Se importan sin partida; revisar si se borró en Contabilidad.'),
  sin_linea_banco: decide('Movimientos cuya partida no toca la cuenta del banco', 'Se importan con el sentido de su operación; revisar la partida.'),
  monto_distinto: decide('Movimientos cuyo monto no es el de su partida (movimiento / partida)', 'Se conserva el monto del movimiento; la contabilidad no se toca.'),
  monto_cero: info('Movimientos bancarios en cero', 'Se importan; no afectan el saldo.'),
  partida_compartida: info('Movimientos que comparten la misma partida', 'Se importan enlazados; esa partida solo se corrige en Contabilidad.'),
  pago_distinto_en_partida: info('Pagos a proveedores cuya partida dice otro monto', 'Se importan enlazados; esa partida solo se corrige en Contabilidad.'),
  antes_del_saldo_inicial: info('Movimientos anteriores al saldo inicial de su cuenta', 'Se importan como historia; no cuentan en el saldo.'),
  numero_vacio: decide('Movimientos bancarios sin número', 'Se les puso S/N y un correlativo; se puede corregir el número.'),
  numero_repetido: decide('Movimientos bancarios con número repetido', 'Se agregó /2, /3… al número; confirmar cuál es el correcto.'),
  proveedor_no_encontrado: info('Movimientos con proveedor que no se encontró', 'Se importan sin proveedor.'),
  conciliado: info('Movimientos marcados como conciliados', 'La marca no se importa; empezar la conciliación en el primer mes que se trabaje aquí.'),
  comprobante_no_encontrado: decide('Tipos de comprobante que no están en el catálogo', 'Se creó el tipo inactivo; ponerle nombre.'),
  cuenta_proveedor_no_encontrada: decide('Proveedores con una cuenta contable que no existe', 'Se importan sin cuenta propia; usarán la cuenta de proveedores por omisión.'),
  comprobante_sin_proveedor: decide('Comprobantes de proveedores que no existen', 'No se importaron; crear el proveedor en el sistema anterior y repetir.'),
  comprobante_sin_fecha: decide('Comprobantes sin fecha', 'No se importaron; completar la fecha en el sistema anterior.'),
  comprobante_sin_numero: decide('Comprobantes sin número', 'Se les puso S/N y un correlativo.'),
  comprobante_repetido: decide('Comprobantes repetidos del mismo proveedor', 'Se agregó /2 al número; confirmar si es el mismo documento y anular el que sobre.'),
  compra_con_tipo_de_nota: decide('Compras con un tipo de comprobante que resta', 'Se importan como deuda, igual que en el sistema anterior.'),
  total_no_cuadra: decide('Comprobantes cuyo total no es la suma de sus partes (total / suma)', 'Se conserva el total; revisar el documento en papel.'),
  nota_sin_documento: decide('Notas aplicadas a un comprobante que no existe', 'Se importan sin aplicar: no cambian ningún saldo.'),
  quedan_repetido: info('Quedan con el mismo número en varios proveedores', 'Se agregó /2 al número.'),
  costo_sin_detalle: info('Comprobantes cuya distribución del costo no se pudo separar', 'Se importan sin el detalle de cuentas; la partida sí lo tiene.'),
  provision_sin_documento: info('Provisiones de comprobantes que no existen', 'No se importan; su partida sigue en Contabilidad.'),
  provision_sin_partida: decide('Comprobantes marcados como provisionados cuya partida no existe', 'Se importan como provisionados y sin partida; revisar en Contabilidad.'),
  provision_distinta: info('Partidas de provisión con otras líneas (comprobantes / partida)', 'Se importan enlazadas; esa partida solo se corrige en Contabilidad.'),
  provision_en_partida_de_banco: info('Provisiones registradas en la partida de un cheque', 'Se importan enlazadas; esa partida solo se corrige en Contabilidad.'),
  documento_en_dos_partidas: decide('Comprobantes que parecen contabilizados dos veces', 'El contador debe revisar las dos partidas y anular la que sobre.'),
  abono_sin_comprobante: decide('Abonos a comprobantes que no existen', 'No se importaron.'),
  abono_sin_monto: info('Abonos en cero o negativos', 'No se importaron.'),
  abono_sin_cheque: decide('Abonos cuyo cheque no se encontró o no se puede usar', 'Se importan como abonos sin cheque, con el motivo.'),
  abono_a_anulado: info('Abonos a comprobantes anulados', 'Se importan; el comprobante no tiene saldo.'),
}

export function bankingFindings(r: BankingImportReport): Finding[] {
  const out: Finding[] = Object.entries(r.warnings).map(([code, b]) => ({
    key: `banking:${code}`, ...(RULES[code] ?? info(code.replace(/_/g, ' '), 'Revisar el detalle.')),
    count: b.count, samples: b.messages.slice(0, SAMPLE_LIMIT),
  }))
  const push = (f: Finding) => { if (f.count > 0) out.push({ ...f, samples: f.samples.slice(0, SAMPLE_LIMIT) }) }
  const accounts = r.parity.accounts.filter((a) => !a.shared && a.difference !== '0.00')
  push({
    key: 'banking:saldo_banco', severity: 'decidir', title: 'Cuentas bancarias que no cuadran con su cuenta contable', count: accounts.length,
    samples: accounts.map((a) => `${a.account}: movimientos ${a.documents}, contabilidad ${a.ledger}. Lo explican: saldo inicial ${a.openingDifference}, `
      + `${a.unlinkedLines} líneas sin movimiento ${a.unlinkedNet}, montos distintos ${a.amountDifferences}`),
    recommendation: 'Registrar en Bancos › Movimientos sin documento lo que falta, y revisar con el contador el saldo inicial y los montos distintos.',
  })
  push({
    key: 'banking:saldo_comprobante', severity: 'decidir', title: 'Comprobantes cuyo saldo no es el del sistema anterior (anterior / calculado)',
    count: r.parity.documents.length, samples: r.parity.documents.map((d) => `${d.document}: ${d.legacy} / ${d.computed}`),
    recommendation: 'Vale lo calculado con sus abonos y notas; revisar esos comprobantes con el proveedor.',
  })
  push({
    key: 'banking:saldo_proveedor', severity: 'decidir', title: 'Proveedores cuyo saldo no es el de su cuenta contable (comprobantes / contabilidad)',
    count: r.parity.suppliers.length, samples: r.parity.suppliers.map((s) => `${s.supplier} (${s.glAccount}): ${s.documents} / ${s.ledger}`),
    recommendation: 'El contador debe revisar esas cuentas; la importación no cambia la contabilidad.',
  })
  push({
    key: 'banking:sin_provisionar', severity: 'info', title: 'Comprobantes sin provisión en contabilidad', count: r.counts['sin_provisionar'] ?? 0, samples: [],
    recommendation: 'Aparecen en Cuentas por pagar › Generar provisión; antes de generarla, confirmar que no estén ya en contabilidad.',
  })
  push({
    key: 'banking:configuracion', severity: 'info', title: 'Configuración de Cuentas por pagar deducida de las provisiones', count: r.settings.length,
    samples: r.settings, recommendation: 'Confirmarla en Cuentas por pagar › Configuración.',
  })
  return out
}
