import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMoney, splitMoney } from '@accounting/shared'

test('splitMoney always adds up to the total', () => {
  for (const total of ['1000.00', '0.01', '0.00', '99999999999.99', '-100.00']) {
    const parts = splitMoney(total, 12)
    assert.equal(parts.length, 12)
    assert.equal(addMoney(...parts), total)
  }
  assert.deepEqual(splitMoney('10.00', 3), ['3.33', '3.33', '3.34'])
})
