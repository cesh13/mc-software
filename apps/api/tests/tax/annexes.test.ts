import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consumer, dteOf, get, mk, ok, post, purchase, sale, setSetting, setup, type App } from './helpers.js'

const annex = (t: App, id: string, period = '2026-11') => ok(get(t, `/annexes/${id}?period=${period}`))
const row = async (t: App, id: string, period?: string) => {
  const a = await annex(t, id, period)
  assert.equal(a.rows.length, 1, JSON.stringify(a))
  assert.equal(a.rows[0].length, a.columns.length)
  return a.rows[0].join(';')
}
const dteText = (n: number) => ({ control: `DTE03M001P00100000000000000${n}`, code: `0000000${n}AAAA4AAA8AAA00000000000${n}` })

test('annex 1: printed and electronic documents, each with its own layout', async () => {
  const { t, supplier } = await setup()
  await mk(t, sale('0055', supplier, { amounts: { taxable: '200.00', vat: '26.00', exempt: '10.00', vatPerceived: '2.00' } }))
  // The total leaves the perception out.
  assert.equal(await row(t, '1'),
    '12/11/2026;1;03;15041RES1;A1;0055;0055;06140202021022;FERRETERIA EL CLAVO;10.00;0.00;200.00;26.00;0.00;0.00;236.00;;4;3;1')
  const d = dteText(1)
  await mk(t, sale('56', supplier, { documentDate: '2026-10-02', documentClass: '4', documentTypeCode: '05', dte: dteOf(1) }))
  assert.equal(await row(t, '1', '2026-10'),
    `02/10/2026;4;05;${d.control};SELLO1;${d.code};;06140202021022;FERRETERIA EL CLAVO;0.00;0.00;200.00;26.00;0.00;0.00;226.00;;1;3;1`)
})

test('annex 1: the classification starts in 2025 and the DTE order changed in November 2022', async () => {
  const { t, supplier } = await setup()
  const d = dteText(1)
  await mk(t, sale('1', supplier, { documentDate: '2022-10-31', documentClass: '4', dte: dteOf(1) }))
  const r = (await row(t, '1', '2022-10')).split(';')
  assert.deepEqual([r[3], r[5], r[17], r[18]], [d.code, d.control, '0', '0'])
})

test('annex 2: one line per day, with the range of documents', async () => {
  const { t } = await setup()
  for (const [n, gross] of [['10', '11.30'], ['9', '22.60'], ['11', '1.13']] as const) await mk(t, consumer(n, gross))
  assert.equal(await row(t, '2'),
    '12/11/2026;1;01;15041RES1;A1;9;11;9;11;;0.00;0.00;0.00;35.03;0.00;0.00;0.00;0.00;0.00;35.03;1;3;2')
  for (const n of [2, 1]) await mk(t, consumer(`D${n}`, '5.00', { documentDate: '2026-10-02', documentClass: '4', dte: dteOf(n) }))
  assert.equal(await row(t, '2', '2026-10'),
    `02/10/2026;4;01;N/A;N/A;N/A;N/A;${dteText(1).code};${dteText(2).code};;0.00;0.00;0.00;10.00;0.00;0.00;0.00;0.00;0.00;10.00;1;3;2`)
  // Notes are not admitted: they stay out, with a warning.
  await mk(t, consumer('N1', '5.00', { documentTypeCode: '05', documentDate: '2026-10-03' }))
  const a = await annex(t, '2', '2026-10')
  assert.deepEqual([a.rows.length, a.issues.filter((i: any) => i.message.includes('no admite')).length], [1, 1])
})

test('annex 3: total without VAT nor perception, other charges as exempt, imports in class 3', async () => {
  const { t, supplier } = await setup()
  await mk(t, purchase('7', supplier, {
    amounts: { internalTaxable: '100.00', internalVat: '13.00', internalExempt: '5.00', fovial: '2.00', cotrans: '1.00', vatPerceived: '1.00' },
  }))
  assert.equal(await row(t, '3'),
    '10/11/2026;1;03;7;06140202021022;FERRETERIA EL CLAVO;8.00;0.00;0.00;100.00;0.00;0.00;0.00;13.00;108.00;;1;1;2;5;3')
  await mk(t, purchase('8', supplier, {
    documentDate: '2026-10-10', documentTypeCode: '12', amounts: { importTaxable: '100.00', importVat: '13.00' }, classification: null,
  }))
  assert.match(await row(t, '3', '2026-10'), /^10\/10\/2026;3;12;8;.*;100.00;0.00;13.00;100.00;;1;0;0;0;3$/)
  const a = await annex(t, '3', '2026-10')
  assert.ok(a.issues.some((i: any) => i.blocking && i.message.startsWith('Falta clasificar')))
})

test('annex 5: identified by DUI or NIT; the renta does not go here', async () => {
  const { t } = await setup()
  await mk(t, purchase('1', '', {
    partyId: null, partySnapshot: { name: 'Señora del Maíz', dui: '01234567-8' }, documentTypeCode: '14',
    amounts: { excludedAmount: '50.00', excludedVat: '6.50', incomeTaxWithheld: '5.00' },
  }))
  assert.equal(await row(t, '5'), '2;012345678;SEÑORA DEL MAIZ;10/11/2026;A1;1;50.00;6.50;1;1;2;5;5')
  assert.equal((await annex(t, '3')).rows.length, 0)
})

test('annexes 6 to 12: what was collected from the empresa and what it collected', async () => {
  const { t, supplier } = await setup()
  const withholding = { number: '77', series: 'R1', resolution: 'RES-2', date: '2026-11-20' }
  await mk(t, purchase('1', supplier, {
    withholding, amounts: { internalTaxable: '100.00', internalVat: '13.00', vatPerceived: '1.00', vatAdvance: '2.00', vatWithheld: '1.00', vatWithheldFull: '13.00' },
  }))
  await mk(t, sale('2', supplier, {
    withholding, amounts: { taxable: '200.00', vat: '26.00', vatWithheld: '2.00', vatPerceived: '2.00', vatAdvance: '4.00' },
  }))
  const nit = '06140202021022'
  assert.equal(await row(t, '6'), `${nit};10/11/2026;A1;1;100.00;2.00;;6`)
  assert.equal(await row(t, '7'), `${nit};20/11/2026;07;R1;77;200.00;2.00;;7`)
  assert.equal(await row(t, '8'), `${nit};10/11/2026;03;A1;1;100.00;1.00;;8`)
  assert.equal(await row(t, '9'), `${nit};12/11/2026;03;15041RES1;A1;2;200.00;2.00;;9`)
  assert.equal(await row(t, '10'), `${nit};20/11/2026;07;RES2;R1;77;100.00;1.00;;10`)
  assert.equal(await row(t, '11'), `${nit};12/11/2026;15041RES1;A1;2;200.00;4.00;;11`)
  assert.equal(await row(t, '12'), `${nit};20/11/2026;07;R1;RES2;77;100.00;13.00;;12`)
})

test('voided documents: typing errors are not reported', async () => {
  const { t, supplier } = await setup()
  const void_ = async (e: { id: string }, kind: string) => ok(post(t, `/entries/${e.id}/void`, { kind, reason: 'prueba' }))
  await void_(await mk(t, sale('1', supplier)), 'error')
  await void_(await mk(t, sale('2', supplier)), 'extraviado')
  await void_(await mk(t, consumer('3', '1.00', { documentClass: '4', dte: dteOf(1) })), 'anulado')
  const a = await annex(t, 'anulados')
  assert.deepEqual(a.rows.map((r: string[]) => r.join(';')).sort(), [
    '15041RES1;1;2;2;03;X;A1;2;2;', `${dteText(1).control};4;0;0;01;D;SELLO1;0;0;${dteOf(1).generationCode}`,
  ])
  assert.ok(a.fileName.length <= 25)
})

test('the file handed out is remembered, and told apart from later changes', async () => {
  const { t, supplier } = await setup()
  assert.equal((await post(t, '/annexes/1/generate', { period: '2026-11' })).json.code, 'annex_empty')
  await mk(t, sale('1', supplier))
  const f = await ok(post(t, '/annexes/1/generate', { period: '2026-11' }))
  assert.deepEqual([f.fileName, f.encoding, f.content.endsWith(';1\r\n')], ['F07_A1_202611.csv', 'windows-1252', true])
  const runs = () => ok(get(t, '/annexes/runs?period=2026-11'))
  assert.equal((await runs())[0].changed, false)
  await mk(t, sale('2', supplier))
  assert.equal((await runs())[0].changed, true)
  await setSetting(t, 'defaultIncomeType', '2')
  assert.equal((await annex(t, '1')).rows[0][18], '2')
})
