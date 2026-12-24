import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCode, ok, setup, today } from '../sales/helpers.js'
import { fakeCertificate, hacienda, readSigned } from './hacienda.js'
import { invalidationDeadline } from '../../../../modules/dte/services/deadline.js'
import { amountInWords } from '../../../../modules/dte/lib/words.js'

const sentTo = (w: { state: { calls: { path: string; body: any }[] } }, path: string) => w.state.calls.filter((c) => c.path === path)
const RECEPTION = '/fesv/recepciondte'

test('test environment: signed document, verified signature, seal stored in document and book', async () => {
  const w = await hacienda()
  const doc = await w.sold(w.sale())
  assert.equal(doc.dteState, 'aceptado')
  const [call] = sentTo(w, RECEPTION)
  const { valid, json } = readSigned(call!.body.documento, w.cert.publicKey)
  assert.ok(valid)
  assert.deepEqual([call!.body.ambiente, call!.body.version, call!.body.tipoDte], ['00', 4, '03'])
  assert.equal(json.identificacion.numeroControl, 'DTE-03-M001P001-000000000000001')
  assert.match(json.identificacion.codigoGeneracion, /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/)
  assert.deepEqual([json.resumen.montoTotalOperacion, json.resumen.totalPagar, json.resumen.tributos[0].valor], [113, 113, 13])
  assert.equal(json.receptor.correo, 'cliente@example.com')
  assert.equal(w.book.seals.get(doc.id)!.length, 40)
})

test('one correlative per establishment for every type; per type only when authorised', async () => {
  const w = await setup()
  const no = async (id: string) => (await ok(w.t, '/api/dte/documents')).find((x: any) => x.sourceRef === id).controlNo as string
  const a = await w.sold(w.sale())
  const b = await w.sold(w.sale({ seriesId: w.series.F }))
  assert.equal(await no(a.id), 'DTE-03-M001P001-000000000000001')
  assert.equal(await no(b.id), 'DTE-01-M001P001-000000000000002')
  await w.set('dte', 'numberingScope', 'autorizado')
  // The new series skips the number that this type already used this year.
  const next = async () => no((await w.sold(w.sale({ seriesId: w.series.F }))).id)
  assert.deepEqual([await next(), await next()], ['DTE-01-M001P001-000000000000001', 'DTE-01-M001P001-000000000000003'])
})

test('no connection: the sale is saved and the queue sends it later', async () => {
  const w = await hacienda()
  w.state.mode = 'down'
  const doc = await w.sold(w.sale())
  assert.equal(doc.dteState, 'enviado')
  w.state.mode = 'accept'
  await w.round()
  assert.equal((await w.rows())[0].state, 'aceptado')
  // It asked first and sent only after Hacienda said it did not have it.
  assert.deepEqual(w.state.calls.map((c) => c.path), ['/fesv/recepcion/consultadte', RECEPTION])
})

test('answer lost: Hacienda is asked and the document is not sent twice', async () => {
  const w = await hacienda()
  w.state.mode = 'lost-answer'
  await w.sold(w.sale())
  w.state.mode = 'accept'
  await w.round()
  assert.equal((await w.rows())[0].state, 'aceptado')
  assert.equal(sentTo(w, RECEPTION).length, 1)
})

test('rejected: the customer is corrected and it goes again with the same numbers', async () => {
  const w = await hacienda()
  w.state.mode = 'reject'
  const doc = await w.sold(w.sale())
  assert.equal(doc.dteState, 'rechazado')
  const [before] = await w.rows()
  assert.match(before.rejection.message, /CORREO NO VÁLIDO/)
  assert.ok(before.correctBy)
  w.state.mode = 'accept'
  await ok(w.t, `/api/parties/parties/${w.customer}`, { email: 'corregido@example.com' }, 'PATCH')
  const after = await ok(w.t, `/api/sales/documents/${doc.id}/correct`, {})
  assert.deepEqual([after.dteState, after.total, after.customer.email], ['aceptado', doc.total, 'corregido@example.com'])
  const [row] = await w.rows()
  assert.deepEqual([row.generationCode, row.controlNo], [before.generationCode, before.controlNo])
  assert.equal(readSigned(sentTo(w, RECEPTION)[1]!.body.documento, w.cert.publicKey).json.receptor.correo, 'corregido@example.com')
  assertCode(await w.t.request(`/api/sales/documents/${doc.id}/correct`, { body: {} }), 'dte_not_rejected')
})

test('rejected and voided: discarded without an invalidation, and out of the books as an error', async () => {
  const w = await hacienda()
  w.state.mode = 'reject'
  const doc = await w.sold(w.sale())
  const gone = await ok(w.t, `/api/sales/documents/${doc.id}/void`, { reason: 'No se corrige' })
  assert.equal(gone.dteState, 'descartado')
  assert.deepEqual(w.book.voided, [{ ref: doc.id, kind: 'error' }])
  assert.equal(sentTo(w, '/fesv/anulardte').length, 0)
  const [gaps] = await ok(w.t, '/api/dte/documents/gaps')
  assert.equal(gaps.unused.length, 1)
})

test('a sale waiting for an answer cannot be voided', async () => {
  const w = await hacienda()
  w.state.mode = 'down'
  const doc = await w.sold(w.sale())
  assertCode(await w.t.request(`/api/sales/documents/${doc.id}/void`, { body: { reason: 'Error de cliente' } }), 'dte_in_progress')
  assert.equal((await ok(w.t, `/api/sales/documents/${doc.id}`)).status, 'emitido')
})

test('invalidation: event with the seal of the document; without connection it waits in the queue', async () => {
  const w = await hacienda()
  const doc = await w.sold(w.sale())
  w.state.mode = 'down'
  const gone = await ok(w.t, `/api/sales/documents/${doc.id}/void`, { reason: 'Cliente desistió' })
  assert.deepEqual([gone.status, gone.dteState], ['anulado', 'invalidacion_pendiente'])
  w.state.mode = 'accept'
  await w.round()
  const [row] = await w.rows()
  assert.equal(row.state, 'invalidado')
  const { json } = readSigned(sentTo(w, '/fesv/anulardte')[0]!.body.documento, w.cert.publicKey)
  assert.deepEqual([json.documento.selloRecibido, json.documento.codigoGeneracionR, json.motivo.tipoAnulacion], [row.seal, null, 2])
})

test('contingency: issued without sending, reported on leaving and then sent', async () => {
  const w = await hacienda()
  await ok(w.t, `/api/dte/establishments/${w.est}/contingency`, { type: '3' })
  const doc = await w.sold(w.sale())
  assert.equal(doc.dteState, 'contingencia')
  assert.equal(w.state.calls.length, 0)
  await ok(w.t, `/api/dte/establishments/${w.est}/contingency/leave`, {})
  assert.deepEqual(w.state.calls.map((c) => c.path), ['/fesv/contingencia', RECEPTION])
  const event = readSigned(w.state.calls[0]!.body.documento, w.cert.publicKey).json
  const sent = readSigned(w.state.calls[1]!.body.documento, w.cert.publicKey).json
  assert.equal(event.detalleDTE[0].codigoGeneracion, sent.identificacion.codigoGeneracion)
  assert.deepEqual([sent.identificacion.tipoModelo, sent.identificacion.tipoOperacion, sent.identificacion.tipoContingencia], [2, 2, 3])
  assert.equal((await w.rows())[0].state, 'aceptado')
})

test('missing data is explained and nothing is saved', async () => {
  const w = await setup()
  const partyId = await w.party('105', { departmentCode: null, address: null })
  const r = await w.sell(w.sale({ partyId }))
  assertCode(r, 'dte_invalid')
  assert.match(r.json.error, /Cliente:.*dirección/)
  assert.equal((await ok(w.t, '/api/sales/documents')).length, 0)
})

test('credit note with retention: amount before it, total after it, and its share on the line', async () => {
  const w = await hacienda()
  const doc = await w.sold(w.sale({ partyId: await w.party('102', { isLargeTaxpayer: true }) }))
  await ok(w.t, '/api/sales/documents/credit-notes', {
    seriesId: w.series.NC, date: today, originalId: doc.id, reason: 'devolucion', lines: [{ lineId: doc.lines[0].id, quantity: '10' }],
  })
  const { json } = readSigned(sentTo(w, RECEPTION)[1]!.body.documento, w.cert.publicKey)
  assert.deepEqual([json.resumen.montoTotalOperacion, json.resumen.ivaRete, json.resumen.totalPagar, json.cuerpoDocumento[0].ivaRete], [113, 1, 112, 1])
  assert.equal(json.documentoRelacionado[0].numeroDocumento, (await w.rows()).find((x) => x.sourceRef === doc.id).generationCode)
})

test('credentials: another NIT or a wrong password is refused and nothing is ever returned', async () => {
  const w = await hacienda()
  const put = (body: object) => w.t.request('/api/dte/credentials', { method: 'PUT', body: { environment: 'pruebas', ...body } })
  assertCode(await put({ certificatePassword: 'otra' }), 'certificate_password', 400)
  assertCode(await put({ certificate: fakeCertificate('06142222222222').xml }), 'certificate_other_nit')
  const status = await ok(w.t, '/api/dte/status')
  assert.deepEqual(status.credentials.pruebas, { user: true, password: true, certificate: true, certificatePassword: true })
  assert.ok(!JSON.stringify(status).includes('clave-de-prueba'))
  const stored = JSON.stringify(w.t.sqlite.prepare('select * from core_secrets').all())
  assert.ok(!stored.includes('clave-de-prueba') && !stored.includes('CertificadoMH'))
})

test('deadlines and amounts in words', () => {
  const rule = { months: 3, businessDays: 10 }
  assert.equal(invalidationDeadline('01', '2026-11-30', rule), '2027-02-28')
  assert.equal(invalidationDeadline('03', '2026-12-24', rule), '2027-01-14')
  assert.match(amountInWords('1121.05'), /^MIL CIENTO VEINTI[UÚ]N/i)
})
