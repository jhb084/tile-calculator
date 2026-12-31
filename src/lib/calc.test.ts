import { describe, expect, test } from 'vitest';
import { allocate, boxToOpening, DEFAULTS, estimate, herringbonePreview, isValidQuad, layoutTiles, packCount, previewCells, quote, wallProjection } from './calc';
import type { Opening, Pattern, Point, Quad, QuoteInput } from './calc';
// @ts-expect-error 타입 선언이 없는 기준 구현
import { estimate as refEstimate, layoutTiles as refLayout } from '../../reference/calc.mjs';

const square = { a: 300, b: 300, thickness: 8, perBox: 11, unitPrice: 1500 };
const rect = { a: 600, b: 300, thickness: 9, perBox: 8, unitPrice: 3000 };
const room = (width: number, height: number, openings?: Opening[]) => [{ width, height, openings }];
const K = (r: { layout: number; order: number; boxes: number }) => ({ layout: r.layout, order: r.order, boxes: r.boxes });

describe('기준 테스트 T1~T8', () => {
  test('T1 정배열 2000x2000 / 300각 + 부자재 단가', () => {
    const r = estimate({ surfaces: room(2000, 2000), tile: square, pattern: 'straight', prices: { adhesiveBag: 12000, groutBag: 5000 } });
    expect(K(r)).toEqual({ layout: 49, order: 51, boxes: 5 });
    expect(r.adhesiveBags).toBe(1);
    expect(r.groutBags).toBe(1);
    expect(r.groutKg.toFixed(3)).toBe('0.751');
    expect([r.supply, r.vat, r.total]).toEqual([99500, 9950, 109450]);
  });

  test('T2 정배열 1800x1500 / 600x300', () => {
    const r = estimate({ surfaces: room(1800, 1500), tile: rect, pattern: 'straight' });
    expect(K(r)).toEqual({ layout: 15, order: 16, boxes: 2 });
    expect(r.total).toBe(52800);
  });

  test('T3 벽돌쌓기 2500x1700 은 정배열보다 1장 많다', () => {
    expect(K(estimate({ surfaces: room(2500, 1700), tile: rect, pattern: 'straight' }))).toEqual({ layout: 26, order: 27, boxes: 4 });
    expect(K(estimate({ surfaces: room(2500, 1700), tile: rect, pattern: 'brick' }))).toEqual({ layout: 27, order: 28, boxes: 4 });
  });

  test('T4 문 개구부(가운데, 바닥) 3000x2400 - 900x2100', () => {
    const surfaces = room(3000, 2400, [{ width: 900, height: 2100 }]);
    expect(K(estimate({ surfaces, tile: rect, pattern: 'straight' }))).toEqual({ layout: 34, order: 36, boxes: 5 });
    expect(K(estimate({ surfaces, tile: rect, pattern: 'brick' }))).toEqual({ layout: 37, order: 39, boxes: 5 });
  });

  test('T5 헤링본은 이론 장수 x (1 + 로스율)', () => {
    const r = estimate({ surfaces: room(3000, 2400, [{ width: 900, height: 2100 }]), tile: rect, pattern: 'herringbone' });
    expect(K(r)).toEqual({ layout: 34, order: 34, boxes: 5 });
  });

  test('T6 로스율 직접 입력이 배치 장수보다 적으면 경고', () => {
    const r = estimate({ surfaces: room(2000, 2000), tile: square, pattern: 'straight', lossOverride: 0.05 });
    expect([r.order, r.boxes]).toEqual([47, 5]);
    expect(r.warnings).toHaveLength(1);
  });

  test('T7 단가 VAT 포함이면 합계에서 역산', () => {
    const r = estimate({ surfaces: room(1800, 1500), tile: rect, pattern: 'straight', vatIncluded: true });
    expect([r.supply, r.vat, r.total]).toEqual([43636, 4364, 48000]);
  });

  test('T8 조각 재사용(톱날 3mm)', () => {
    expect(packCount([299, 299], 600, 3)).toBe(2);
    expect(packCount([298, 298], 600, 3)).toBe(1);
  });
});

describe('기준 구현과 대조', () => {
  test('무작위 입력 3000건의 결과가 모두 같다', () => {
    let seed = 7;
    const rnd = (lo: number, hi: number) => {
      seed = (seed * 48271) % 2147483647;
      return lo + Math.floor((seed / 2147483647) * (hi - lo + 1));
    };
    const patterns: Pattern[] = ['straight', 'brick', 'herringbone'];
    for (let n = 0; n < 3000; n++) {
      const surfaces = Array.from({ length: rnd(1, 3) }, () => {
        const width = rnd(100, 6000);
        const height = rnd(100, 4000);
        // 왼쪽 절반과 오른쪽 절반에 하나씩 두어 겹치지 않게 한다.
        const openings: Opening[] = [];
        if (rnd(0, 1)) openings.push({ width: rnd(1, width >> 1), height: rnd(1, height), x: 0, y: 0 });
        if (rnd(0, 1)) {
          const h = rnd(1, height >> 1);
          openings.push({ width: rnd(1, width >> 2), height: h, x: width >> 1, y: rnd(0, height - h) });
        }
        return { width, height, openings };
      });
      const input = {
        surfaces, pattern: patterns[rnd(0, 2)], joint: rnd(0, 20),
        tile: { a: rnd(40, 1200), b: rnd(40, 1200), thickness: rnd(3, 30), perBox: rnd(1, 40), unitPrice: rnd(0, 9000) },
        lossOverride: rnd(0, 3) ? null : rnd(0, 30) / 100,
        prices: { adhesiveBag: rnd(0, 20000), groutBag: rnd(0, 9000) },
        discountRate: rnd(0, 30) / 100, vatIncluded: rnd(0, 1) === 1,
      };
      const { adhesiveCost: _a, groutCost: _g, subtotal: _s, ...mine } = estimate(input);
      expect(mine, JSON.stringify(input)).toEqual(refEstimate(input));
    }
  });

  test('톱날 손실을 바꿔도 같다', () => {
    for (const kerf of [0, 1, 5, 10]) {
      for (const brick of [false, true]) {
        const s = { width: 2530, height: 1710 };
        expect(layoutTiles(s, rect, 2, brick, kerf)).toBe(refLayout(s, rect, 2, brick, kerf));
      }
    }
  });

  test('최대 입력(100m x 100m, 10mm 타일)도 멈추지 않는다', () => {
    const start = performance.now();
    layoutTiles({ width: 100000, height: 100000 }, { a: 10, b: 10 }, 2, true);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('여러 면·품목 견적', () => {
  const base: QuoteInput = {
    items: [{ id: 'A', tile: square, joint: 2, lossOverride: null }],
    surfaces: [
      { id: '1', itemId: 'A', pattern: 'straight', width: 2000, height: 2000 },
      { id: '2', itemId: 'A', pattern: 'straight', width: 2000, height: 2000 },
    ],
    prices: { adhesiveBag: 12000, groutBag: 5000 }, discountRate: 0.1, vatIncluded: false, coef: DEFAULTS,
  };

  test('같은 품목은 합산 후 한 번만 올림한다', () => {
    const q = quote(base);
    expect(K(q.lines[0])).toEqual({ layout: 98, order: 101, boxes: 10 }); // 98 x 1.03 = 100.94
    expect(q.adhesiveBags).toBe(2);
    expect(q.groutBags).toBe(1);
    // 110장 x 1500 + 2 x 12000 + 5000 = 194000, 10% 할인 174600, VAT 17460
    expect([q.subtotal, q.supply, q.vat, q.total]).toEqual([194000, 174600, 17460, 192060]);
  });

  test('면별 소계의 합은 할인 전 합계와 같다', () => {
    const q = quote({
      ...base,
      items: [...base.items, { id: 'B', tile: { ...rect, unitPrice: 3333 }, joint: 3, lossOverride: null }],
      surfaces: [
        ...base.surfaces,
        { id: '3', itemId: 'B', pattern: 'brick', width: 2510, height: 1700 },
        { id: '4', itemId: 'B', pattern: 'herringbone', width: 1333, height: 1777 },
      ],
    });
    expect(q.surfaces.map((s) => s.id)).toEqual(['1', '2', '3', '4']);
    expect(q.surfaces.reduce((x, s) => x + s.subtotal, 0)).toBe(q.subtotal);
  });

  test('헤링본과 정배열이 섞이면 여유율을 이중으로 적용하지 않는다', () => {
    const q = quote({
      ...base,
      items: [{ id: 'A', tile: rect, joint: 2, lossOverride: null }],
      surfaces: [
        { id: '1', itemId: 'A', pattern: 'straight', width: 1800, height: 1500 },
        { id: '2', itemId: 'A', pattern: 'herringbone', width: 3000, height: 2400, openings: [{ width: 900, height: 2100 }] },
      ],
    });
    expect(q.lines[0].order).toBe(16 + 34);
  });

  test('배정된 면이 없는 품목은 제외한다', () => {
    expect(quote({ ...base, surfaces: [] })).toMatchObject({ lines: [], total: 0 });
  });

  test('금액 배분의 합이 정확하다', () => {
    expect(allocate(100, [1, 1, 1]).reduce((x, y) => x + y)).toBe(100);
  });
});

describe('미리보기', () => {
  test('잘린 타일을 구분한다', () => {
    const p = previewCells({ width: 2000, height: 2000 }, square, 2, false);
    expect(p.cells).toHaveLength(49);
    expect(p.cells.filter((c) => !c.cut)).toHaveLength(36);
  });

  test('타일이 많으면 일부만 그린다', () => {
    const p = previewCells({ width: 100000, height: 100000 }, { a: 10, b: 10 }, 2, true);
    expect(p.cropped).toBe(true);
    expect(p.cells.length).toBeLessThan(3000);
  });

  test('헤링본 무늬가 빈틈과 겹침 없이 화면을 덮는다', () => {
    for (const tile of [{ a: 600, b: 300 }, { a: 75, b: 150 }, { a: 430, b: 170 }]) {
      const p = herringbonePreview({ width: 3000, height: 2000 }, tile, 0);
      for (let x = 7.3; x < p.width; x += 61) {
        for (let y = 5.1; y < p.height; y += 53) {
          expect(p.cells.filter((c) => x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h)).toHaveLength(1);
        }
      }
    }
  });
});

describe('사진에서 문·창 치수 구하기', () => {
  // 3000x2400 벽을 왼쪽으로 30도 비스듬히, 5m 앞에서 찍은 핀홀 카메라
  const wall = { width: 3000, height: 2400 };
  const shoot = (x: number, y: number): Point => {
    const t = Math.PI / 6;
    const dx = x - 1500;
    const depth = 5000 + dx * Math.sin(t);
    return { x: 2000 + (3000 * dx * Math.cos(t)) / depth, y: 1500 - (3000 * (y - 1300)) / depth };
  };
  const quad: Quad = [shoot(0, 2400), shoot(3000, 2400), shoot(3000, 0), shoot(0, 0)];

  test('비스듬한 사진에서도 실제 치수가 나온다', () => {
    const view = wallProjection(quad);
    const p = view.toWall(shoot(700, 2100))!;
    const q = view.toWall(shoot(1600, 0))!;
    expect(boxToOpening({ x0: p.x, y0: q.y, x1: q.x, y1: p.y }, wall)).toEqual({ width: 900, height: 2100, x: 700, y: 0 });
    const back = view.toPhoto(p);
    expect(back.x).toBeCloseTo(shoot(700, 2100).x, 6);
    expect(back.y).toBeCloseTo(shoot(700, 2100).y, 6);
  });

  test('지평선 너머는 계산하지 않는다', () => {
    expect(wallProjection(quad).toWall({ x: 7000, y: 1500 })).not.toBeNull();
    expect(wallProjection(quad).toWall({ x: 7400, y: 1500 })).toBeNull(); // 오른쪽 소실점은 x≈7196
  });

  test('엇갈린 모서리를 가려낸다', () => {
    expect(isValidQuad(quad)).toBe(true);
    expect(isValidQuad([quad[1], quad[0], quad[2], quad[3]])).toBe(false);
    expect(isValidQuad([quad[2], quad[3], quad[0], quad[1]])).toBe(true);
    expect(isValidQuad([quad[0], quad[0], quad[2], quad[3]])).toBe(false);
  });

  test('벽 끝 20mm 이내는 끝에 붙이고, 벽 밖으로 나가지 않는다', () => {
    expect(boxToOpening({ x0: 0.5, y0: 0.007, x1: 1.2, y1: 0.5 }, wall)).toEqual({ width: 1500, height: 1200, x: 1500, y: 0 });
    expect(boxToOpening({ x0: 0.8, y0: 0.9, x1: 0.2, y1: 0.3 }, wall)).toEqual({ width: 1800, height: 1440, x: 600, y: 720 });
  });
});
