import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, packCount } from './calc.mjs';

const square = { a: 300, b: 300, thickness: 8, perBox: 11, unitPrice: 1500 };
const rect = { a: 600, b: 300, thickness: 9, perBox: 8, unitPrice: 3000 };
const room = (width, height, openings) => [{ width, height, openings }];
const pick = (r, keys) => Object.fromEntries(keys.map((k) => [k, r[k]]));
const K = ['layout', 'order', 'boxes'];

test('T1 정배열 2000x2000 / 300각 + 부자재 단가', () => {
  const r = estimate({ surfaces: room(2000, 2000), tile: square, pattern: 'straight', prices: { adhesiveBag: 12000, groutBag: 5000 } });
  assert.deepEqual(pick(r, K), { layout: 49, order: 51, boxes: 5 });
  assert.equal(r.adhesiveBags, 1);
  assert.equal(r.groutBags, 1);
  assert.equal(r.groutKg.toFixed(3), '0.751');
  assert.deepEqual(pick(r, ['supply', 'vat', 'total']), { supply: 99500, vat: 9950, total: 109450 });
});

test('T2 정배열 1800x1500 / 600x300', () => {
  const r = estimate({ surfaces: room(1800, 1500), tile: rect, pattern: 'straight' });
  assert.deepEqual(pick(r, K), { layout: 15, order: 16, boxes: 2 });
  assert.equal(r.total, 52800);
});

test('T3 벽돌쌓기 2500x1700 은 정배열보다 1장 많다', () => {
  const s = estimate({ surfaces: room(2500, 1700), tile: rect, pattern: 'straight' });
  const b = estimate({ surfaces: room(2500, 1700), tile: rect, pattern: 'brick' });
  assert.deepEqual(pick(s, K), { layout: 26, order: 27, boxes: 4 });
  assert.deepEqual(pick(b, K), { layout: 27, order: 28, boxes: 4 });
});

test('T4 문 개구부(가운데, 바닥) 3000x2400 - 900x2100', () => {
  const s = room(3000, 2400, [{ width: 900, height: 2100 }]);
  assert.deepEqual(pick(estimate({ surfaces: s, tile: rect, pattern: 'straight' }), K), { layout: 34, order: 36, boxes: 5 });
  assert.deepEqual(pick(estimate({ surfaces: s, tile: rect, pattern: 'brick' }), K), { layout: 37, order: 39, boxes: 5 });
});

test('T5 헤링본은 이론 장수 x (1 + 로스율)', () => {
  const r = estimate({ surfaces: room(3000, 2400, [{ width: 900, height: 2100 }]), tile: rect, pattern: 'herringbone' });
  assert.deepEqual(pick(r, K), { layout: 34, order: 34, boxes: 5 });
});

test('T6 로스율 직접 입력이 배치 장수보다 적으면 경고', () => {
  const r = estimate({ surfaces: room(2000, 2000), tile: square, pattern: 'straight', lossOverride: 0.05 });
  assert.deepEqual(pick(r, ['order', 'boxes']), { order: 47, boxes: 5 });
  assert.equal(r.warnings.length, 1);
});

test('T7 단가 VAT 포함이면 합계에서 역산', () => {
  const r = estimate({ surfaces: room(1800, 1500), tile: rect, pattern: 'straight', vatIncluded: true });
  assert.deepEqual(pick(r, ['supply', 'vat', 'total']), { supply: 43636, vat: 4364, total: 48000 });
});

test('T8 조각 재사용(톱날 3mm)', () => {
  assert.equal(packCount([299, 299], 600, 3), 2); // 299+3+299 = 601 > 600
  assert.equal(packCount([298, 298], 600, 3), 1); // 298+3+298 = 599
});
