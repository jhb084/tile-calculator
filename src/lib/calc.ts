// 타일 견적 계산 (단위: 길이 mm, 면적 m², 금액 원). 기준 구현은 reference/calc.mjs.
import defaults from '../../data/defaults.json';

export type Pattern = 'straight' | 'brick' | 'herringbone';
export interface Opening { width: number; height: number; x?: number; y?: number }
export interface Surface { width: number; height: number; openings?: Opening[] }
export interface Tile { a: number; b: number; thickness: number; perBox: number; unitPrice?: number }
export interface Coefficients {
  jointMm: number;
  kerfMm: number;
  spareRate: number;
  herringboneLossRate: number;
  vatRate: number;
  adhesive: { bagKg: number; kgPerM2ByMaxSideMm: { maxSide: number | null; kgPerM2: number }[] };
  grout: { bagKg: number; densityKgPerL: number; wasteRate: number };
}
export interface BagPrices { adhesiveBag?: number; groutBag?: number }

export const DEFAULTS: Coefficients = defaults;

const EPS = 0.5; // mm 허용오차
const ceil = (v: number) => Math.ceil(v - 1e-9);
const sum = (values: number[]) => values.reduce((x, y) => x + y, 0);

/* ---------- 배치 ---------- */

interface Piece { x0: number; len: number }
interface Row { y0: number; y1: number; isTop: boolean; pieces: Piece[] }

const holesOf = ({ width, openings = [] }: Surface) =>
  openings.map((o) => {
    const x = o.x ?? (width - o.width) / 2; // x 생략 = 가로 중앙
    const y = o.y ?? 0; // y 생략 = 바닥
    return { x0: x, x1: x + o.width, y0: y, y1: y + o.height };
  });

// 줄 단위 배치. 벽돌쌓기의 밀림, 맨 윗줄 여부, 걸리는 개구부가 같은 줄은 조각이 같으므로 재사용한다.
function layoutRows(surface: Surface, { a, b }: Pick<Tile, 'a' | 'b'>, joint: number, brick: boolean) {
  const { width, height } = surface;
  const px = a + joint;
  const py = b + joint;
  const fullRows = Math.floor((height + joint + EPS) / py);
  const rem = height - fullRows * py;
  const cutH = rem > EPS ? rem : 0;
  const count = fullRows + (cutH ? 1 : 0);
  const holes = holesOf(surface);
  const cache = new Map<string, Piece[]>();

  const row = (r: number): Row => {
    const isTop = cutH > 0 && r === count - 1;
    const shifted = brick && r % 2 === 1;
    const y0 = r * py;
    const y1 = Math.min(y0 + b, height);
    // 줄 전체가 개구부 높이 안에 있을 때만 그 개구부 안의 타일을 뺄 수 있다.
    const active = holes.filter((h) => y0 >= h.y0 - EPS && y1 <= h.y1 + EPS);
    const key = `${shifted}|${active.map((h) => holes.indexOf(h)).join()}`;
    let pieces = cache.get(key);
    if (!pieces) {
      pieces = [];
      const offset = shifted ? px / 2 : 0;
      for (let k = 0; k * px - offset < width - EPS; k++) {
        const left = k * px - offset;
        const x0 = Math.max(left, 0);
        const len = Math.min(left + a, width) - x0;
        if (len <= EPS) continue;
        if (active.some((h) => x0 >= h.x0 - EPS && x0 + len <= h.x1 + EPS)) continue;
        pieces.push({ x0, len });
      }
      cache.set(key, pieces);
    }
    return { y0, y1, isTop, pieces };
  };
  return { count, cutH, row };
}

/** 한 면을 줄 단위로 배치해 필요한 원판 타일 수를 구한다. */
export function layoutTiles(
  surface: Surface, tile: Pick<Tile, 'a' | 'b'>, joint: number, brick: boolean, kerf = DEFAULTS.kerfMm,
): number {
  const { a, b } = tile;
  const { count, cutH, row } = layoutRows(surface, tile, joint, brick);
  let full = 0;
  const fullHeightCuts: number[] = [];
  const topStripCuts: number[] = [];
  for (let r = 0; r < count; r++) {
    const { isTop, pieces } = row(r);
    if (isTop) {
      for (const p of pieces) topStripCuts.push(Math.min(p.len, a));
      continue;
    }
    // 가로로 잘리는 조각은 줄의 양 끝에만 생긴다.
    full += pieces.length;
    const ends = pieces.length > 1 ? [pieces[0], pieces[pieces.length - 1]] : pieces;
    for (const p of ends) {
      if (p.len < a - EPS) {
        full--;
        fullHeightCuts.push(p.len);
      }
    }
  }
  const stripsPerTile = cutH ? Math.max(1, Math.floor((b + kerf) / (cutH + kerf))) : 1;
  return full + packCount(fullHeightCuts, a, kerf) + Math.ceil(packCount(topStripCuts, a, kerf) / stripsPerTile);
}

/** First-Fit Decreasing: 길이 stock 원판에서 조각들을 잘라낼 때 필요한 원판 수 */
export function packCount(pieces: number[], stock: number, kerf: number): number {
  const bins: number[] = [];
  let start = 0;
  let last = NaN;
  for (const p of [...pieces].sort((x, y) => y - x)) {
    // 남은 길이는 줄기만 하므로, 같은 길이의 조각은 직전에 맞은 원판부터 찾아도 결과가 같다.
    if (p !== last) start = 0;
    last = p;
    while (start < bins.length && bins[start] < p - EPS) start++;
    if (start < bins.length) bins[start] -= p + kerf;
    else bins.push(stock - p - kerf);
  }
  return bins.length;
}

/* ---------- 미리보기 도형 (수량 계산에는 쓰지 않는다) ---------- */

export interface Cell { x: number; y: number; w: number; h: number; cut: boolean }
export interface PreviewLayout { width: number; height: number; cropped: boolean; cells: Cell[] }

// 너무 촘촘하면 같은 비율로 왼쪽 아래 일부만 그린다.
function previewArea({ width, height }: Surface, moduleArea: number, maxCells: number) {
  const scale = Math.min(1, Math.sqrt((maxCells * moduleArea) / (width * height)));
  return { width: width * scale, height: height * scale, cropped: scale < 1 };
}

export function previewCells(
  surface: Surface, tile: Pick<Tile, 'a' | 'b'>, joint: number, brick: boolean, maxCells = 2500,
): PreviewLayout {
  const area = previewArea(surface, (tile.a + joint) * (tile.b + joint), maxCells);
  const { count, row } = layoutRows(surface, tile, joint, brick);
  const holes = holesOf(surface);
  const cells: Cell[] = [];
  for (let r = 0; r < count; r++) {
    const { y0, y1, isTop, pieces } = row(r);
    if (y0 >= area.height) break;
    for (const { x0, len } of pieces) {
      if (x0 >= area.width) break;
      const x1 = x0 + len;
      const notched = holes.some((h) => x0 < h.x1 - EPS && x1 > h.x0 + EPS && y0 < h.y1 - EPS && y1 > h.y0 + EPS);
      cells.push({ x: x0, y: y0, w: len, h: y1 - y0, cut: isTop || len < tile.a - EPS || notched });
    }
  }
  return { ...area, cells };
}

/** 헤링본 무늬 예시. 가로 타일과 세로 타일 한 쌍을 (W,W), (L,-L) 방향으로 반복한다. */
export function herringbonePreview(
  surface: Surface, tile: Pick<Tile, 'a' | 'b'>, joint: number, maxCells = 1200,
): PreviewLayout {
  const long = Math.max(tile.a, tile.b);
  const short = Math.min(tile.a, tile.b);
  const L = long + joint;
  const W = short + joint;
  const area = previewArea(surface, L * W, maxCells);
  const cells: Cell[] = [];
  const add = (x: number, y: number, w: number, h: number) => {
    if (x < area.width && y < area.height && x + w > 0 && y + h > 0) cells.push({ x, y, w, h, cut: false });
  };
  // x+y = 2iW, x-y = 2jL 이므로 화면을 덮는 i, j 범위를 바로 구할 수 있다.
  const iMax = Math.ceil((area.width + area.height) / (2 * W)) + 1;
  const iMin = -Math.ceil((2 * L) / W) - 1;
  const jMin = -Math.ceil((area.height + 2 * L) / (2 * L)) - 1;
  const jMax = Math.ceil((area.width + L) / (2 * L)) + 1;
  for (let j = jMin; j <= jMax; j++) {
    for (let i = iMin; i <= iMax; i++) {
      const x = i * W + j * L;
      const y = i * W - j * L;
      add(x, y, long, short);
      add(x + L, y + W - L, short, long);
    }
  }
  return { ...area, cells };
}

/* ---------- 수량 ---------- */

export function adhesiveRate(tile: Pick<Tile, 'a' | 'b'>, coef: Coefficients = DEFAULTS): number {
  const side = Math.max(tile.a, tile.b);
  return coef.adhesive.kgPerM2ByMaxSideMm.find((r) => r.maxSide === null || side <= r.maxSide)!.kgPerM2;
}

export function netArea(s: Surface): number {
  let area = (s.width * s.height) / 1e6;
  for (const o of s.openings ?? []) area -= (o.width * o.height) / 1e6;
  if (area <= 0) throw new Error('개구부 면적이 시공 면적 이상입니다');
  return area;
}

export interface PatternedSurface extends Surface { pattern: Pattern }

interface QuantityInput {
  surfaces: PatternedSurface[];
  tile: Tile;
  joint: number;
  coef: Coefficients;
  spareRate: number;
  herringboneLossRate: number;
  lossOverride: number | null;
}

/** 타일 품목 하나의 수량. 모든 면을 합친 뒤 여유율과 박스 올림을 한 번만 적용한다. */
function quantify(input: QuantityInput) {
  const { surfaces, tile, joint, coef, spareRate, herringboneLossRate, lossOverride } = input;
  const { a, b, thickness, perBox, unitPrice = 0 } = tile;
  const moduleM2 = ((a + joint) * (b + joint)) / 1e6;

  const parts = surfaces.map((s) => {
    const netM2 = netArea(s);
    const herringbone = s.pattern === 'herringbone';
    const theoretical = netM2 / moduleM2;
    const layout = herringbone
      ? ceil(theoretical * (1 + herringboneLossRate))
      : layoutTiles(s, tile, joint, s.pattern === 'brick', coef.kerfMm);
    // 금액을 면별로 나눌 때 쓰는 비중 (올림 전 필요 장수)
    const weight = lossOverride !== null ? theoretical
      : herringbone ? theoretical * (1 + herringboneLossRate) : layout * (1 + spareRate);
    return { netM2, theoretical, layout, herringbone, weight };
  });

  const netM2 = sum(parts.map((p) => p.netM2));
  const theoretical = netM2 / moduleM2;
  const placed = sum(parts.filter((p) => !p.herringbone).map((p) => p.layout));
  const herringboneTheoretical = sum(parts.filter((p) => p.herringbone).map((p) => p.netM2)) / moduleM2;
  const herringboneTiles = ceil(herringboneTheoretical * (1 + herringboneLossRate));
  const layout = placed + herringboneTiles;

  const order = lossOverride !== null
    ? ceil(theoretical * (1 + lossOverride))
    : ceil(placed * (1 + spareRate)) + herringboneTiles;
  const boxes = ceil(order / perBox);
  const purchased = boxes * perBox;

  const adhesiveKg = netM2 * adhesiveRate(tile, coef);
  const adhesiveBags = ceil(adhesiveKg / coef.adhesive.bagKg);
  const g = coef.grout;
  const groutKg = ((a + b) / (a * b)) * joint * thickness * g.densityKgPerL * netM2 * (1 + g.wasteRate);
  const groutBags = ceil(groutKg / g.bagKg);

  const warnings: string[] = [];
  if (a === b && herringboneTheoretical > 0) warnings.push('헤링본은 직사각형 타일이 필요합니다');
  if (lossOverride !== null && placed > 0 && order < placed + herringboneTheoretical) {
    warnings.push('직접 입력한 로스율이 배치 계산 장수보다 적습니다');
  }

  return {
    parts, netM2, theoretical, layout, order, boxes, purchased,
    spareTiles: purchased - order,
    lossRate: order / theoretical - 1,
    adhesiveKg, adhesiveBags, groutKg, groutBags,
    boxPrice: perBox * unitPrice,
    pricePerM2: unitPrice / ((a * b) / 1e6),
    tileCost: purchased * unitPrice,
    warnings,
  };
}

/* ---------- 금액 ---------- */

/** 할인 후 VAT 별도면 가산, 포함이면 공급가를 역산한다. */
export function settle(subtotal: number, discountRate: number, vatIncluded: boolean, vatRate = DEFAULTS.vatRate) {
  const discounted = Math.round(subtotal * (1 - discountRate));
  const supply = vatIncluded ? Math.round(discounted / (1 + vatRate)) : discounted;
  const vat = vatIncluded ? discounted - supply : Math.round(supply * vatRate);
  return { discounted, supply, vat, total: supply + vat };
}

/** 금액을 비중대로 나누되 합이 정확히 total이 되도록 한다. */
export function allocate(total: number, weights: number[]): number[] {
  const all = sum(weights);
  let used = 0;
  let acc = 0;
  return weights.map((w) => {
    acc += w;
    const upTo = all > 0 ? Math.round((total * acc) / all) : 0;
    const share = upTo - used;
    used = upTo;
    return share;
  });
}

export interface EstimateInput {
  surfaces: Surface[];
  tile: Tile;
  pattern: Pattern;
  joint?: number;
  spareRate?: number;
  herringboneLossRate?: number;
  lossOverride?: number | null;
  prices?: BagPrices;
  discountRate?: number;
  vatIncluded?: boolean;
  coef?: Coefficients;
}

export function estimate(input: EstimateInput) {
  const {
    surfaces, tile, pattern,
    coef = DEFAULTS,
    joint = coef.jointMm,
    spareRate = coef.spareRate,
    herringboneLossRate = coef.herringboneLossRate,
    lossOverride = null,
    prices = {}, discountRate = 0, vatIncluded = false,
  } = input;
  const { parts: _parts, ...q } = quantify({
    surfaces: surfaces.map((s) => ({ ...s, pattern })), tile, joint, coef, spareRate, herringboneLossRate, lossOverride,
  });
  const adhesiveCost = q.adhesiveBags * (prices.adhesiveBag ?? 0);
  const groutCost = q.groutBags * (prices.groutBag ?? 0);
  const subtotal = q.tileCost + adhesiveCost + groutCost;
  const { supply, vat, total } = settle(subtotal, discountRate, vatIncluded, coef.vatRate);
  return { ...q, adhesiveCost, groutCost, subtotal, supply, vat, total };
}
export type Estimate = ReturnType<typeof estimate>;

export interface QuoteItem { id: string; tile: Tile; joint: number; lossOverride: number | null }
export interface QuoteSurface extends PatternedSurface { id: string; itemId: string }
export interface QuoteInput {
  items: QuoteItem[];
  surfaces: QuoteSurface[];
  prices: BagPrices;
  discountRate: number;
  vatIncluded: boolean;
  coef: Coefficients;
}

/** 여러 면·품목 견적. 면이 하나도 배정되지 않은 품목은 제외한다. */
export function quote({ items, surfaces, prices, discountRate, vatIncluded, coef }: QuoteInput) {
  const bySurface = new Map<string, { id: string; netM2: number; layout: number; subtotal: number }>();
  const lines = items.flatMap((item) => {
    const own = surfaces.filter((s) => s.itemId === item.id);
    if (own.length === 0) return [];
    const { parts, ...q } = quantify({
      surfaces: own, tile: item.tile, joint: item.joint, coef,
      spareRate: coef.spareRate, herringboneLossRate: coef.herringboneLossRate, lossOverride: item.lossOverride,
    });
    const adhesiveCost = q.adhesiveBags * (prices.adhesiveBag ?? 0);
    const groutCost = q.groutBags * (prices.groutBag ?? 0);
    const areas = parts.map((p) => p.netM2);
    const tileShare = allocate(Math.round(q.tileCost), parts.map((p) => p.weight));
    const adhesiveShare = allocate(Math.round(adhesiveCost), areas);
    const groutShare = allocate(Math.round(groutCost), areas);
    own.forEach((s, i) => bySurface.set(s.id, {
      id: s.id, netM2: parts[i].netM2, layout: parts[i].layout,
      subtotal: tileShare[i] + adhesiveShare[i] + groutShare[i],
    }));
    return [{ id: item.id, ...q, adhesiveCost, groutCost }];
  });
  const total = (pick: (l: (typeof lines)[number]) => number) => sum(lines.map(pick));
  const subtotal = total((l) => l.tileCost + l.adhesiveCost + l.groutCost);
  return {
    lines,
    surfaces: surfaces.flatMap((s) => bySurface.get(s.id) ?? []),
    netM2: total((l) => l.netM2),
    boxes: total((l) => l.boxes),
    adhesiveBags: total((l) => l.adhesiveBags),
    adhesiveCost: total((l) => l.adhesiveCost),
    groutBags: total((l) => l.groutBags),
    groutCost: total((l) => l.groutCost),
    subtotal,
    ...settle(subtotal, discountRate, vatIncluded, coef.vatRate),
  };
}
export type Quote = ReturnType<typeof quote>;
