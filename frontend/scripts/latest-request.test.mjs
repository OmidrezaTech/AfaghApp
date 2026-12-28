import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LatestRequest, parseOrderId } from '../src/lib/latestRequest.ts';
import { normalizeSearch } from '../src/lib/servicePresentation.ts';

test('late response cannot overwrite a more recently selected order', async () => {
  const gate = new LatestRequest();
  let displayed;
  let completeOld;
  const old = gate.start();
  const oldResponse = new Promise((resolve) => { completeOld = resolve; }).then((data) => {
    if (gate.isCurrent(old)) displayed = data;
  });
  const current = gate.start();
  if (gate.isCurrent(current)) displayed = 'current order';
  completeOld('previous order');
  await oldResponse;
  assert.equal(displayed, 'current order');
});
test('closing and reopening a conversation invalidates outstanding responses', () => {
  const gate = new LatestRequest();
  const old = gate.start();
  gate.invalidate();
  assert.equal(gate.isCurrent(old), false);
  const reopened = gate.start();
  assert.equal(gate.isCurrent(old), false);
  assert.equal(gate.isCurrent(reopened), true);
});
test('order deeplinks cannot pass invalid or unsafe IDs', () => {
  for (const value of [null, '', '0', '-1', '1.5', '1e3', 'NaN', 'Infinity', ' 1', '1/chat', '9007199254740992']) {
    assert.equal(parseOrderId(value), null);
  }
  assert.equal(parseOrderId('42'), 42);
  assert.equal(parseOrderId('9007199254740991'), Number.MAX_SAFE_INTEGER);
});
test('Persian, Arabic and ASCII search digits are equivalent', () => {
  assert.equal(normalizeSearch('  كد ملی ۱۲٣  '), 'کد ملی 123');
  assert.equal(normalizeSearch('پرونده\u200cشماره ۰۰۲'), normalizeSearch('پرونده شماره 002'));
});
