import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiresCustomerReview, validSettlementAmount } from '../src/lib/actionPresentation.ts';

test('only invoiced and delivered requests require customer review', () => {
  for (const status of ['invoiced', 'delivered']) assert.equal(requiresCustomerReview(status), true);
  for (const status of ['created', 'accepted', 'paid', 'in_progress', 'completed', 'cancelled', 'disputed', 'unknown']) assert.equal(requiresCustomerReview(status), false);
});
test('settlement accepts whole positive amounts within a known balance', () => {
  assert.equal(validSettlementAmount(1, 100), true);
  assert.equal(validSettlementAmount(100, 100), true);
});
test('settlement rejects excess, invalid, or unsafe values', () => {
  for (const amount of [0, -1, 101, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER+1]) assert.equal(validSettlementAmount(amount, 100), false);
  for (const balance of [NaN, Infinity, -1, 0]) assert.equal(validSettlementAmount(1, balance), false);
});
