// Tax rates and thresholds, by effective date. Registered by the platform core,
// not by the `tax` module: sales and purchases need them even when it is off.
import { z } from 'zod'
import type { SettingDef } from './settings.js'

export const TAX_NS = 'tax'

const rate = z.string().regex(/^\d{1,2}(\.\d{1,4})?$/, 'Escriba un porcentaje, por ejemplo 13 o 1.5.')
const amount = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Escriba un monto con dos decimales.')

const dated = (key: string, label: string, schema: z.ZodType, value: unknown): SettingDef =>
  ({ namespace: TAX_NS, key, label, schema, default: value, dated: true })

// Defaults are a proposal until the accountant confirms them (PREGUNTAS P4, P5, P22).
export const TAX_RATE_SETTINGS: SettingDef[] = [
  dated('vatRate', 'Tasa de IVA (%)', rate, '13'),
  dated('withholdingRate', 'IVA retenido (%)', rate, '1'),
  dated('withholdingMinBase', 'IVA retenido: monto mínimo sin IVA', amount, '100.00'),
  dated('perceptionRate', 'IVA percibido (%)', rate, '1'),
  dated('perceptionMinBase', 'IVA percibido: monto mínimo sin IVA', amount, '100.00'),
  dated('incomeTaxRate', 'Renta retenida (%)', rate, '10'),
  dated('isLargeTaxpayer', 'La empresa es gran contribuyente', z.boolean(), false),
]
