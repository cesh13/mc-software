import { test } from 'node:test'
import assert from 'node:assert/strict'
import { purchaseTaxes, saleTaxes, splitGross, taxTotal, type TaxRates } from '@accounting/shared'

const rates: TaxRates = {
  vatRate: '13', withholdingRate: '1', withholdingMinBase: '100.00', perceptionRate: '1', perceptionMinBase: '100.00',
  incomeTaxRate: '10', isLargeTaxpayer: false,
}
const large = { ...rates, isLargeTaxpayer: true }

test('VAT, withholding and perception follow the size of both parties', () => {
  assert.deepEqual(purchaseTaxes({ taxable: '100.00', otherIsLarge: true }, rates), { vat: '13.00', vatWithheld: '0.00', vatPerceived: '1.00' })
  assert.deepEqual(purchaseTaxes({ taxable: '99.99', otherIsLarge: true }, rates), { vat: '13.00', vatWithheld: '0.00', vatPerceived: '0.00' })
  assert.equal(purchaseTaxes({ taxable: '500', otherIsLarge: true, goods: false }, rates).vatPerceived, '0.00')
  assert.equal(purchaseTaxes({ taxable: '500', otherIsLarge: false, goods: false }, large).vatWithheld, '5.00')
  assert.equal(purchaseTaxes({ taxable: '500', otherIsLarge: true }, large).vatWithheld, '0.00')
  assert.equal(saleTaxes({ taxable: '500', otherIsLarge: true }, rates).vatWithheld, '5.00')
  assert.equal(saleTaxes({ taxable: '500', otherIsLarge: false }, large).vatPerceived, '5.00')
})

test('a gross amount splits without losing a cent', () => {
  assert.deepEqual(splitGross('113.00', '13'), { net: '100.00', vat: '13.00' })
  assert.deepEqual(splitGross('10.00', '13'), { net: '8.85', vat: '1.15' })
})

test('the total leaves out what was withheld', () => {
  assert.equal(taxTotal('compras', {
    internalTaxable: '100.00', internalVat: '13.00', vatPerceived: '1.00', fovial: '2.00', vatWithheld: '1.00', vatWithheldFull: '13.00',
  }), '116.00')
})
