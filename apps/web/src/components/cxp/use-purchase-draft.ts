'use client'

import { useState } from 'react'
import {
  addMoney, isZeroMoney, purchaseCost, purchaseDueDate, purchaseTaxes, purchaseTotal, subMoney, ZERO,
  type ApAmounts, type ApDocument, type DtePurchase, type Money, type Party, type TaxRates,
} from '@accounting/shared'
import { parseQtyInput, todayIso } from '@/components/inventario/format'
import { isBlankPart, partLine, type PartLine } from '@/components/modulo/CounterpartGrid'
import { useModuleQuery } from '@/components/modulo/use-module'
import { noSupplier, type SupplierValue } from '@/components/terceros/SupplierPicker'
import { goodsLine, isBlankGoods, type GoodsLine } from './StockGrid'
import { AP_DOCS, useDocumentTypes, useOpenDocuments, useSuppliers } from './use-ap'

const TAXES = ['vat', 'vatWithheld', 'vatPerceived'] as const
type Tax = (typeof TAXES)[number]
const TEXTS = ['number', 'issueDate', 'receivedDate', 'dueDate', 'taxPeriod', 'orderNo', 'withholdingNo', 'notes', 'generationCode', 'controlNo', 'seal'] as const
type Texts = Record<(typeof TEXTS)[number], string>
export type AmountKey = keyof ApAmounts

const zeroAmounts: ApAmounts = { taxable: ZERO, exempt: ZERO, vat: ZERO, vatWithheld: ZERO, vatPerceived: ZERO, incomeTax: ZERO, otherCharge: ZERO }

// State of the purchase being captured. Taxes follow the taxable amount until
// the person writes one, which is what the paper document says.
export function usePurchaseDraft(doc: ApDocument | null) {
  const today = todayIso()
  const [t, setT] = useState<Texts>(() => doc
    ? (Object.fromEntries(TEXTS.map((k) => [k, doc[k] ?? ''])) as Texts)
    : { number: '', issueDate: today, receivedDate: today, dueDate: '', taxPeriod: '', orderNo: '', withholdingNo: '', notes: '', generationCode: '', controlNo: '', seal: '' })
  const [typeId, setTypeId] = useState(doc?.typeId ?? '')
  const [appliesToId, setAppliesToId] = useState(doc?.appliesToId ?? '')
  const [supplier, setSupplier] = useState<SupplierValue>(() =>
    doc ? { text: doc.partyCode, party: { id: doc.partyId, code: doc.partyCode, name: doc.partyName } as Party } : noSupplier)
  const [amounts, setAmounts] = useState<ApAmounts>(() => doc ? (Object.fromEntries(Object.keys(zeroAmounts).map((k) => [k, doc[k as AmountKey]])) as ApAmounts) : zeroAmounts)
  const [typed, setTyped] = useState<ReadonlySet<Tax>>(() => new Set(doc ? TAXES : []))
  const [lines, setLines] = useState<PartLine[]>(() => [
    ...(doc?.costLines ?? []).map((l) => partLine({ accountId: l.accountId, costCenterId: l.costCenterId ?? '', detail: l.detail, debit: l.amount })), partLine(),
  ])
  const [goods, setGoods] = useState<GoodsLine[]>(() => [
    ...(doc?.stockLines ?? []).map((l) => goodsLine({ ...l, lotNo: l.lotNo ?? '', expiresOn: l.expiresOn ?? '' })), goodsLine(),
  ])
  const [isOpening, setIsOpening] = useState(doc?.isOpening ?? false)
  const types = useDocumentTypes()
  const suppliers = useSuppliers()
  const rates = useModuleQuery<TaxRates>(`${AP_DOCS}/tax-rates`, { at: t.issueDate }, !!t.issueDate)
  const type = types.data?.find((x) => x.id === typeId)
  const terms = suppliers.data?.find((s) => s.partyId === supplier.party?.id)
  const targets = useOpenDocuments(type?.isNote ? supplier.party?.id : undefined)
  const usedGoods = goods.filter((l) => !isBlankGoods(l))

  const computed = rates.data && purchaseTaxes({ taxable: amounts.taxable, otherIsLarge: !!terms?.isLargeTaxpayer }, rates.data)
  const a: ApAmounts = { ...amounts }
  if (computed) for (const k of TAXES) if (!typed.has(k)) a[k] = computed[k]
  const total = purchaseTotal(a)
  const cost = purchaseCost(a)
  const used = lines.filter((l) => !isBlankPart(l))
  const spread = addMoney(...used.map((l) => l.debit), ...usedGoods.map((l) => l.total))
  const remaining = subMoney(cost, spread)

  function setAmount(key: AmountKey, value: Money) {
    if ((TAXES as readonly string[]).includes(key)) setTyped((cur) => new Set(cur).add(key as Tax))
    setAmounts((cur) => ({ ...cur, [key]: value }))
  }
  // A DTE brings its own taxes: they are kept as the document says.
  function fromDte(dte: DtePurchase, party: Party | null) {
    const { taxable, exempt, vat, vatWithheld, vatPerceived, incomeTax, otherCharge } = dte
    setAmounts({ taxable, exempt, vat, vatWithheld, vatPerceived, incomeTax, otherCharge })
    setTyped(new Set(TAXES))
    setT((cur) => ({
      ...cur, number: dte.number, issueDate: dte.issueDate ?? cur.issueDate, generationCode: dte.generationCode ?? '',
      controlNo: dte.controlNo ?? '', seal: dte.seal ?? '',
    }))
    const match = types.data?.find((x) => x.dteType === dte.dteType)
    if (match) setTypeId(match.id)
    setSupplier(party ? { text: party.code, party } : noSupplier)
  }
  function build(post: boolean): Record<string, unknown> | string {
    if (!supplier.party) return 'Elija el proveedor de la lista.'
    if (!type) return 'Elija el tipo de comprobante.'
    if (!t.number.trim()) return 'Escriba el número del comprobante.'
    if (!t.issueDate || !t.receivedDate) return 'Escriba las fechas (dd/mm/aaaa).'
    if (type.isNote && !appliesToId) return 'Elija el comprobante al que se aplica la nota.'
    const line = used.findIndex((l) => !l.accountId || isZeroMoney(l.debit))
    if (line >= 0) return `Distribución, línea ${line + 1}: elija la cuenta y escriba el monto.`
    const product = type.isNote || isOpening ? [] : usedGoods
    const bad = product.findIndex((l) => !l.itemId || !l.warehouseId || !parseQtyInput(l.quantity))
    if (bad >= 0) return `Productos, línea ${bad + 1}: revise el código, la bodega y la cantidad.`
    if ((used.length || product.length) && !isZeroMoney(remaining)) return `Falta distribuir ${remaining} del comprobante.`
    return {
      ...t, ...a, partyId: supplier.party.id, typeId, appliesToId: type.isNote ? appliesToId : null, isOpening, post: post && !isOpening,
      costLines: used.map((l) => ({ accountId: l.accountId, costCenterId: l.costCenterId || null, detail: l.detail, amount: l.debit })),
      stockLines: product.map((l) => ({ itemId: l.itemId, warehouseId: l.warehouseId, quantity: parseQtyInput(l.quantity), total: l.total, lotNo: l.lotNo, expiresOn: l.expiresOn })),
    }
  }
  return {
    t, setText: (patch: Partial<Texts>) => setT((cur) => ({ ...cur, ...patch })), types: types.data ?? [], type, typeId, setTypeId,
    appliesToId, setAppliesToId, targets: (targets.data ?? []).filter((x) => !x.isNote), supplier, setSupplier, terms, amounts: a, setAmount,
    // Back to the calculated taxes.
    recalculate: typed.size ? () => setTyped(new Set()) : undefined,
    total, cost, remaining, lines, setLines, goods, setGoods, hasGoods: usedGoods.length > 0, isOpening, setIsOpening, fromDte, build,
    suggestedDue: t.receivedDate ? purchaseDueDate(t.receivedDate, terms?.creditDays ?? 0, false) : '',
  }
}
