// 타일 견적 참조 구현 (단위: 길이 mm, 면적 m², 금액 원)
import { readFileSync } from 'node:fs';
export const DEFAULTS = JSON.parse(readFileSync(new URL('../data/defaults.json', import.meta.url), 'utf8'));

const EPS = 0.5; // mm 허용오차

// 한 면을 줄 단위로 배치해 필요한 원판 타일 수를 구한다. brick=true면 홀수 줄을 반 칸 민다.
export function layoutTiles({ width, height, openings = [] }, { a, b }, joint, brick, kerf = DEFAULTS.kerfMm) {
  const px = a + joint;
  const py = b + joint;
  const fullRows = Math.floor((height + joint + EPS) / py);
  const rem = height - fullRows * py;
  const cutH = rem > EPS ? rem : 0;

  let full = 0;
  const fullHeightCuts = []; // 높이 b, 길이 절단 조각
  const topStripCuts = [];   // 높이 cutH 인 맨 윗줄 조각

  // 개구부: x=왼쪽에서, y=바닥에서의 위치. 생략하면 가로 중앙, 바닥에 붙은 문으로 본다.
  const holes = openings.map((o) => {
    const x = o.x ?? (width - o.width) / 2;
    return { x0: x, x1: x + o.width, y0: o.y ?? 0, y1: (o.y ?? 0) + o.height };
  });

  const rows = fullRows + (cutH ? 1 : 0);
  for (let r = 0; r < rows; r++) {
    const isTop = cutH > 0 && r === rows - 1;
    const offset = brick && r % 2 === 1 ? px / 2 : 0;
    for (let k = 0; k * px - offset < width - EPS; k++) {
      const left = k * px - offset;
      const len = Math.min(left + a, width) - Math.max(left, 0);
      if (len <= EPS) continue;
      const x0 = Math.max(left, 0);
      const y0 = r * py;
      const y1 = Math.min(y0 + b, height);
      // 개구부 안에 완전히 들어가는 타일은 제외. 걸치는 타일은 1장으로 센다.
      if (holes.some((h) => x0 >= h.x0 - EPS && x0 + len <= h.x1 + EPS && y0 >= h.y0 - EPS && y1 <= h.y1 + EPS)) continue;
      if (isTop) topStripCuts.push(Math.min(len, a));
      else if (len >= a - EPS) full++;
      else fullHeightCuts.push(len);
    }
  }

  const stripsPerTile = cutH ? Math.max(1, Math.floor((b + kerf) / (cutH + kerf))) : 1;
  return full
    + packCount(fullHeightCuts, a, kerf)
    + Math.ceil(packCount(topStripCuts, a, kerf) / stripsPerTile);
}

// First-Fit Decreasing: 길이 stock 원판에서 조각들을 잘라낼 때 필요한 원판 수
export function packCount(pieces, stock, kerf) {
  const bins = [];
  for (const p of [...pieces].sort((x, y) => y - x)) {
    const i = bins.findIndex((left) => left >= p - EPS);
    if (i >= 0) bins[i] -= p + kerf;
    else bins.push(stock - p - kerf);
  }
  return bins.length;
}

const ceil = (v) => Math.ceil(v - 1e-9);

export function adhesiveRate(tile) {
  const side = Math.max(tile.a, tile.b);
  return DEFAULTS.adhesive.kgPerM2ByMaxSideMm.find((r) => r.maxSide === null || side <= r.maxSide).kgPerM2;
}

export function estimate(input) {
  const {
    surfaces, tile, pattern,
    joint = DEFAULTS.jointMm,
    spareRate = DEFAULTS.spareRate,
    herringboneLossRate = DEFAULTS.herringboneLossRate,
    lossOverride = null,
    prices = {}, discountRate = 0, vatIncluded = false,
  } = input;
  const { a, b, thickness, perBox, unitPrice = 0 } = tile;
  const moduleM2 = ((a + joint) * (b + joint)) / 1e6;

  let netM2 = 0;
  let layout = 0;
  for (const s of surfaces) {
    let area = (s.width * s.height) / 1e6;
    for (const o of s.openings ?? []) area -= (o.width * o.height) / 1e6;
    if (area <= 0) throw new Error('개구부 면적이 시공 면적 이상입니다');
    netM2 += area;
    if (pattern !== 'herringbone') layout += layoutTiles(s, tile, joint, pattern === 'brick');
  }

  const theoretical = netM2 / moduleM2;
  if (pattern === 'herringbone') layout = ceil(theoretical * (1 + herringboneLossRate));

  let order;
  if (lossOverride !== null) order = ceil(theoretical * (1 + lossOverride));
  else if (pattern === 'herringbone') order = layout;
  else order = ceil(layout * (1 + spareRate));

  const boxes = ceil(order / perBox);
  const purchased = boxes * perBox;

  const adhesiveKg = netM2 * adhesiveRate(tile);
  const adhesiveBags = ceil(adhesiveKg / DEFAULTS.adhesive.bagKg);
  const g = DEFAULTS.grout;
  const groutKg = ((a + b) / (a * b)) * joint * thickness * g.densityKgPerL * netM2 * (1 + g.wasteRate);
  const groutBags = ceil(groutKg / g.bagKg);

  const tileCost = purchased * unitPrice;
  const subtotal = tileCost
    + adhesiveBags * (prices.adhesiveBag ?? 0)
    + groutBags * (prices.groutBag ?? 0);
  const discounted = Math.round(subtotal * (1 - discountRate));
  const supply = vatIncluded ? Math.round(discounted / (1 + DEFAULTS.vatRate)) : discounted;
  const vat = vatIncluded ? discounted - supply : Math.round(supply * DEFAULTS.vatRate);

  const warnings = [];
  if (pattern === 'herringbone' && a === b) warnings.push('헤링본은 직사각형 타일이 필요합니다');
  if (lossOverride !== null && pattern !== 'herringbone' && order < layout) {
    warnings.push('직접 입력한 로스율이 배치 계산 장수보다 적습니다');
  }

  return {
    netM2, theoretical, layout, order, boxes, purchased,
    spareTiles: purchased - order,
    lossRate: order / theoretical - 1,
    adhesiveKg, adhesiveBags, groutKg, groutBags,
    boxPrice: perBox * unitPrice,
    pricePerM2: unitPrice / ((a * b) / 1e6),
    tileCost, supply, vat, total: supply + vat, warnings,
  };
}
