// Made-up banks, purchases and payments for the pictures of the manual.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Api = (path: string, json?: unknown, method?: string) => Promise<any>
type Ids = Record<string, string>

export async function seedBancos(api: Api, x: { acc: Ids; type: Ids; cc: Ids; suppliers: [string, string]; item: Ids; warehouse: string; purchaseType: string }): Promise<void> {
  const BNK = '/api/banking'
  const AP = '/api/accounts-payable'
  const setting = (namespace: string, key: string, value: unknown) => api('/api/empresa-settings', { namespace, key, value }, 'PUT')
  const { acc, type } = x

  for (const [key, value] of Object.entries({
    entryTypeId: type.PD, payableAccountId: acc['210101'], vatAccountId: acc['110401'], vatWithheldAccountId: acc['210201'],
    vatPerceivedAccountId: acc['110402'], incomeTaxAccountId: acc['210202'], purchaseMovementTypeId: x.purchaseType,
  })) await setting('ap', key, value)
  const docType: Ids = {}
  for (const [code, name, effect, isNote, dteType] of [
    ['CCF', 'Comprobante de crédito fiscal', 'increase', false, '03'], ['NC', 'Nota de crédito', 'decrease', true, '05'], ['REC', 'Recibo', 'increase', false, null],
  ] as const) docType[code] = (await api(`${AP}/document-types`, { code, name, effect, isNote, dteType })).id
  await api(`${AP}/suppliers/${x.suppliers[0]}`, { creditDays: 30, accountId: null, expenseAccountId: null }, 'PUT')
  await api(`${AP}/suppliers/${x.suppliers[1]}`, { creditDays: 15, accountId: null, expenseAccountId: acc['410203'] }, 'PUT')

  const buy = (partyId: string, typeCode: string, number: string, date: string, over: Record<string, unknown>) =>
    api(`${AP}/documents`, { partyId, typeId: docType[typeCode], number, issueDate: date, receivedDate: date, ...over })
  const [big, small] = x.suppliers
  const first = await buy(big, 'CCF', '1042', '2026-11-10', { taxable: '800.00', vat: '104.00', post: true, costLines: [{ accountId: acc['410203'], amount: '800.00', detail: 'Material de empaque' }] })
  await buy(big, 'CCF', '1077', '2026-12-04', {
    taxable: '405.00', vat: '52.65',
    stockLines: [{ itemId: x.item['A-001'], warehouseId: x.warehouse, quantity: '100', total: '405.00' }],
  })
  const paper = await buy(small, 'CCF', '308', '2026-11-20', { taxable: '120.00', vat: '15.60', post: true })
  await buy(small, 'CCF', '331', '2026-12-09', { taxable: '96.50', vat: '12.55' })
  await buy(small, 'REC', '77', '2026-12-15', { exempt: '45.00' })
  await buy(small, 'NC', '12', '2026-12-10', { taxable: '20.00', vat: '2.60', appliesToId: paper.id, post: true, notes: 'Producto devuelto' })
  await api(`${AP}/quedans`, { partyId: small, date: '2026-12-16', payOn: '2026-12-26', documentIds: [paper.id] })

  const bank = (await api(`${BNK}/banks`, { code: 'EJE', name: 'Banco Ejemplo' })).id
  const account = async (number: string, name: string, kind: string, glAccountId: string, openingBalance: string, nextCheckNumber: string | null) =>
    (await api(`${BNK}/accounts`, { bankId: bank, number, name, kind, glAccountId, openingBalance, openingDate: '2026-11-02', nextCheckNumber })).id as string
  const checking = await account('001-000123-4', 'Operaciones', 'corriente', acc['110102']!, '20000.00', '501')
  const savings = await account('002-000987-1', 'Reserva', 'ahorros', acc['110103']!, '0.00', null)
  const op: Ids = {}
  for (const [code, name, kind, direction, entryType] of [
    ['CHQ', 'Cheque', 'check', 'out', 'EG'], ['REM', 'Remesa', 'deposit', 'in', 'IG'], ['NC', 'Nota de cargo', 'debit_note', 'out', 'EG'], ['TRF', 'Transferencia', 'transfer', 'out', 'EG'],
  ] as const) op[code] = (await api(`${BNK}/transaction-types`, { code, name, kind, direction, entryTypeId: type[entryType] })).id
  const doc = (typeCode: string, date: string, amount: string, concept: string, over: Record<string, unknown>) =>
    api(`${BNK}/documents`, { accountId: checking, typeId: op[typeCode], date, amount, concept, ...over })
  await doc('REM', '2026-12-07', '1840.00', 'Venta de la semana', { number: '88120', lines: [{ accountId: acc['110101'], credit: '1840.00' }] })
  await doc('CHQ', '2026-12-11', '904.00', 'Pago de factura 1042', { partyId: big, payeeName: 'Distribuidora de Muestra, S.A. de C.V.', payments: [{ documentId: first.id, amount: '904.00' }] })
  await doc('CHQ', '2026-12-18', '75.00', 'Limpieza de la oficina', { payeeName: 'Rosa Inventada', postDatedFor: '2027-01-05', lines: [{ accountId: acc['410203'], debit: '75.00' }] })
  await doc('TRF', '2026-12-14', '2000.00', 'Traslado a la cuenta de reserva', { destAccountId: savings })
  await doc('NC', '2026-12-15', '12.50', 'Comisión del banco', { lines: [{ accountId: acc['410203'], debit: '12.50' }] })
}
