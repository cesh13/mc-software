// Zod building blocks for request contracts. Not exported from the package index.
import { Decimal } from 'decimal.js'
import { z } from 'zod'
import { isIsoDate } from './period.js'
import { toMoney } from './money.js'

export const requiredText = (label: string, max: number) =>
  z.string().trim().min(1, `Escriba ${label}.`).max(max, `Admite hasta ${max} caracteres.`)
export const textOrNull = (max: number) =>
  z.string().trim().max(max, `Admite hasta ${max} caracteres.`).transform((v) => (v === '' ? null : v)).nullish()
export const idOrNull = z.string().trim().transform((v) => (v === '' ? null : v)).nullish()
export const isoDate = z.string().refine(isIsoDate, 'Fecha inválida (AAAA-MM-DD).')
export const dateOrNull = z.union([z.literal(''), isoDate]).transform((v) => (v === '' ? null : v)).nullish()
// Zero or positive amount, normalized to two decimals.
export const amountText = z.string().trim().regex(/^\d{1,13}(\.\d{1,2})?$/, 'Monto inválido.').transform((v) => toMoney(v))
export const signedAmount = z.string().trim().regex(/^-?\d{1,13}(\.\d{1,2})?$/, 'Monto inválido.').transform((v) => toMoney(v))
export const positiveAmount = amountText.refine((v) => new Decimal(v).gt(0), 'El monto debe ser mayor que cero.')
