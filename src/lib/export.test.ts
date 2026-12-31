import { expect, test } from 'vitest';
import { DEFAULTS, quote } from './calc';
import { fileName, fromJson, toCsv, toJson, toText } from './export';
import type { QuoteDoc } from './export';
import { defaultState } from './form';

const { b2b, coef } = defaultState();
const tile = { a: 300, b: 300, thickness: 8, perBox: 11, unitPrice: 1500 };
const input = {
  items: [{ id: 'A', name: '=1+1', tile, joint: 2, lossOverride: null }],
  surfaces: [{ id: '1', itemId: 'A', name: '욕실, "안방"', pattern: 'straight' as const, width: 2000, height: 2000 }],
  prices: { adhesiveBag: 12000, groutBag: 5000 }, discountRate: 0.1, vatIncluded: false, coef: DEFAULTS,
};
const doc: QuoteDoc = { ...input, info: { ...b2b.info, client: '가/나 상사', date: '2026-01-02' }, validDays: 30, quote: quote(input) };

test('CSV는 BOM으로 시작하고 특수 문자와 수식을 안전하게 적는다', () => {
  const csv = toCsv(doc);
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain("'=1+1,");
  expect(csv).toContain('"욕실, ""안방"""');
  expect(csv).toContain('소계,99500\r\n할인,-9950\r\n공급가액,89550\r\nVAT,8955\r\n합계(VAT 포함),98505');
});

test('복사 문구에 수량, 할인, 합계와 추정치 안내가 들어간다', () => {
  const text = toText(doc);
  expect(text).toContain('[타일 견적 추정치]\n거래처: 가/나 상사\n견적일: 2026-01-02');
  expect(text).toContain('300×300mm: 5박스 (82,500원)');
  expect(text).toContain('압착시멘트: 16kg, 1포 (12,000원)');
  expect(text).toContain('할인(10%): -9,950원');
  expect(text).toContain('합계(VAT 포함): 98,505원');
  expect(text).not.toMatch(/undefined|NaN|false/);
});

test('JSON은 내보낸 뒤 가져와도 입력값이 같다', () => {
  const edited = { ...b2b, info: { ...b2b.info, client: '상사' }, surfaces: [{ ...b2b.surfaces[0], width: '1234' }] };
  const back = fromJson(toJson(edited, { ...coef, spare: '7' }));
  expect(back.coef.spare).toBe('7');
  expect(back.b2b.info).toEqual(edited.info);
  expect(back.b2b.surfaces[0].width).toBe('1234');
  expect(back.b2b.surfaces[0].itemId).toBe(back.b2b.items[0].id);
});

test('다른 파일은 안내와 함께 거절한다', () => {
  for (const bad of ['{', 'null', '[]', '{"app":"other"}']) expect(() => fromJson(bad)).toThrow(/파일/);
});

test('파일 이름에 쓸 수 없는 문자를 바꾼다', () => {
  expect(fileName(doc.info, 'csv')).toBe('견적_가-나-상사_2026-01-02.csv');
});
