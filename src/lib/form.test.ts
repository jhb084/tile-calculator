import { describe, expect, test } from 'vitest';
import { DEFAULTS } from './calc';
import { convertLength, defaultCoef, defaultState, parseCoef, parseMoney, parseNumber, parseSpace, parseTile, toState } from './form';
import type { OpeningForm, SpaceForm } from './form';

const opening = (id: string, width: string, height: string, x = '', y = ''): OpeningForm => ({ id, width, height, x, y });
const space = (openings: OpeningForm[] = [], width = '3000', height = '2400'): SpaceForm => ({ width, height, openings, pattern: 'straight' });

describe('숫자 해석', () => {
  test('콤마와 공백은 허용하고 숫자가 아닌 값은 거른다', () => {
    expect(parseNumber(' 1,500 ')).toBe(1500);
    expect(parseNumber('1,234,567.5')).toBe(1234567.5);
    for (const bad of ['', 'abc', '1e5', '1,5', '1.2.3', 'Infinity', '-', '.']) expect(parseNumber(bad), bad).toBeNull();
  });

  test('단위 전환은 왕복해도 값이 같다', () => {
    expect(convertLength('2345', 'mm', 'm')).toBe('2.345');
    expect(convertLength('2.345', 'm', 'mm')).toBe('2345');
    expect(convertLength('abc', 'mm', 'm')).toBe('abc');
  });
});

describe('입력 검증', () => {
  test('계수 기본값은 data/defaults.json과 같다', () => {
    expect(parseCoef(defaultCoef()).value).toEqual(DEFAULTS);
  });

  test('공간 범위와 단위', () => {
    expect(parseSpace(space([], '99'), 'mm').errors.width).toContain('100~100,000mm');
    expect(parseSpace(space([], '100001'), 'mm').value).toBeNull();
    expect(parseSpace(space([], '2.3', '2.4'), 'm').value).toMatchObject({ width: 2300, height: 2400 });
  });

  test('개구부 x 생략은 가운데, y 생략은 바닥', () => {
    expect(parseSpace(space([opening('d', '900', '2100')]), 'mm').value?.openings).toEqual([{ width: 900, height: 2100, x: 1050, y: 0 }]);
  });

  test('개구부가 벗어나거나 겹치면 오류, 맞닿는 것은 허용', () => {
    expect(parseSpace(space([opening('d', '900', '2100', '2200')]), 'mm').errors['d.x']).toBeTruthy();
    expect(parseSpace(space([opening('d', '900', '2500')]), 'mm').errors['d.height']).toBeTruthy();
    expect(parseSpace(space([opening('p', '500', '500', '0'), opening('q', '500', '500', '499')]), 'mm').errors['q.all']).toContain('개구부 1');
    expect(parseSpace(space([opening('p', '500', '500', '0'), opening('q', '500', '500', '500')]), 'mm').errors).toEqual({});
    expect(parseSpace(space([opening('d', '3000', '2400')]), 'mm').errors.openings).toBeTruthy();
  });

  test('타일 값', () => {
    const tile = defaultState().b2b.items[0];
    expect(parseTile(tile).value?.lossOverride).toBeNull();
    expect(parseTile({ ...tile, loss: '0' }).value?.lossOverride).toBe(0);
    expect(parseTile({ ...tile, perBox: '1.5' }).errors.perBox).toBe('정수로 입력해 주세요');
    expect(parseTile({ ...tile, a: '', unitPrice: '-1' }).errors).toHaveProperty('a');
    expect(parseTile({ ...tile, unitPrice: '-1' }).errors).toHaveProperty('unitPrice');
  });

  test('부자재 단가를 비우면 0원', () => {
    const { money } = defaultState().b2b;
    expect(parseMoney(money).value?.prices).toEqual({ adhesiveBag: 0, groutBag: 0 });
  });
});

describe('저장 데이터 복원', () => {
  test('손상된 값은 기본값으로 바꾼다', () => {
    // id는 매번 새로 발급하므로 비교에서 뺀다.
    const strip = (v: unknown) => JSON.parse(JSON.stringify(v, (k, x) => (k === 'id' || k === 'itemId' ? undefined : x)));
    for (const bad of [null, 3, 'x', [], { mode: 'b2c', b2c: 1, b2b: { items: 'x', surfaces: [null] }, coef: { kerf: 3 } }]) {
      expect(strip(toState(bad))).toEqual(strip(defaultState()));
    }
  });

  test('면과 품목의 연결을 유지한다', () => {
    const s = defaultState();
    s.b2b.items.push({ ...s.b2b.items[0], id: 'second', name: '포인트' });
    s.b2b.surfaces[0].itemId = 'second';
    const back = toState(JSON.parse(JSON.stringify(s))).b2b;
    expect(back.items.find((i) => i.id === back.surfaces[0].itemId)?.name).toBe('포인트');
  });
});
