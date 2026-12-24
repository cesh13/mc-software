import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMoney, monthlyDepreciation, nextInstallment, nextInstallments, type DepreciationBasis } from '@accounting/shared'

const basis = (cost: string, lifeMonths: number, over: Partial<DepreciationBasis> = {}): DepreciationBasis =>
  ({ cost, salvage: '0.00', lifeMonths, anchorAccumulated: '0.00', anchorInstallments: 0, ...over })
const zero = { accumulated: '0.00', installments: 0 }

test('equal monthly amounts; the last one takes the rounding, up or down', () => {
  const up = nextInstallments(basis('100.00', 36), zero, 100) // 2.78 × 35 = 97.30
  assert.equal(up.length, 36)
  assert.equal(up[0], '2.78')
  assert.equal(up[35], '2.70')
  assert.equal(addMoney(...up), '100.00')
  const down = nextInstallments(basis('100.00', 3), zero, 100)
  assert.deepEqual(down, ['33.33', '33.33', '33.34'])
})

test('residual value is never depreciated and an over-depreciated asset yields nothing', () => {
  const b = basis('1200.00', 12, { salvage: '120.00' })
  assert.equal(monthlyDepreciation(b), '90.00')
  assert.equal(addMoney(...nextInstallments(b, zero, 50)), '1080.00')
  assert.equal(nextInstallment(b, { accumulated: '1170.00', installments: 13 }), '0.00')
})

test('amounts under a cent per month still finish', () => {
  const all = nextInstallments(basis('0.10', 24), zero, 50)
  assert.equal(addMoney(...all), '0.10')
})

test('an anchor spreads what is left over the installments left', () => {
  const b = basis('1300.00', 24, { anchorAccumulated: '100.00', anchorInstallments: 4 })
  assert.equal(monthlyDepreciation(b), '60.00')
  assert.equal(addMoney('100.00', ...nextInstallments(b, { accumulated: '100.00', installments: 4 }, 99)), '1300.00')
})
