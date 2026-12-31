// 화면 입력 상태(문자열), 검증, 저장 데이터 복원
import { DEFAULTS } from './calc';
import type { Coefficients, Opening, Pattern, Surface, Tile } from './calc';

export type Unit = 'mm' | 'm';
export type Errors = Record<string, string>;
export type Parsed<T> = { value: T | null; errors: Errors };

export interface OpeningForm { id: string; width: string; height: string; x: string; y: string }
export interface SpaceForm { width: string; height: string; openings: OpeningForm[]; pattern: Pattern }
export interface SurfaceForm extends SpaceForm { id: string; name: string; itemId: string }
export interface TileForm {
  a: string; b: string; thickness: string; perBox: string; unitPrice: string; joint: string; loss: string;
}
export interface ItemForm extends TileForm { id: string; name: string }
export interface MoneyForm { adhesiveBag: string; groutBag: string; discount: string; vatIncluded: boolean }
export interface CoefForm {
  kerf: string; spare: string; herringbone: string; vat: string;
  adhesiveSmall: string; adhesiveMedium: string; adhesiveLarge: string; adhesiveBagKg: string;
  groutDensity: string; groutWaste: string; groutBagKg: string;
}
export interface InfoForm {
  client: string; site: string; date: string; validDays: string;
  company: string; bizNo: string; owner: string; phone: string; address: string;
}
export interface B2CForm { unit: Unit; space: SpaceForm; tile: TileForm; money: MoneyForm }
export interface B2BForm { unit: Unit; info: InfoForm; items: ItemForm[]; surfaces: SurfaceForm[]; money: MoneyForm }
export interface AppState { mode: 'b2c' | 'b2b'; coef: CoefForm; b2c: B2CForm; b2b: B2BForm }

export const PRESETS = ['100x100', '75x150', '200x200', '250x400', '300x300', '300x600', '600x600', '600x1200'];

let counter = 0;
export const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ---------- 기본값 ---------- */

const trim = (v: number) => String(+v.toFixed(6)); // 부동소수점 꼬리 제거
const pct = (v: number) => trim(v * 100);

export function defaultCoef(): CoefForm {
  const [small, medium, large] = DEFAULTS.adhesive.kgPerM2ByMaxSideMm;
  return {
    kerf: trim(DEFAULTS.kerfMm),
    spare: pct(DEFAULTS.spareRate),
    herringbone: pct(DEFAULTS.herringboneLossRate),
    vat: pct(DEFAULTS.vatRate),
    adhesiveSmall: trim(small.kgPerM2),
    adhesiveMedium: trim(medium.kgPerM2),
    adhesiveLarge: trim(large.kgPerM2),
    adhesiveBagKg: trim(DEFAULTS.adhesive.bagKg),
    groutDensity: trim(DEFAULTS.grout.densityKgPerL),
    groutWaste: pct(DEFAULTS.grout.wasteRate),
    groutBagKg: trim(DEFAULTS.grout.bagKg),
  };
}

const defaultTile = (): TileForm => ({
  a: '300', b: '300', thickness: '8', perBox: '11', unitPrice: '0', joint: trim(DEFAULTS.jointMm), loss: '',
});
const defaultSpace = (): SpaceForm => ({ width: '2000', height: '2000', openings: [], pattern: 'straight' });
const defaultMoney = (): MoneyForm => ({ adhesiveBag: '', groutBag: '', discount: '0', vatIncluded: false });

export const newOpening = (): OpeningForm => ({ id: newId(), width: '900', height: '2100', x: '', y: '0' });
export const newItem = (name: string): ItemForm => ({ id: newId(), name, ...defaultTile() });
export const newSurface = (name: string, itemId: string, unit: Unit): SurfaceForm => {
  const space = defaultSpace();
  return {
    id: newId(), name, itemId, ...space,
    width: convertLength(space.width, 'mm', unit), height: convertLength(space.height, 'mm', unit),
  };
};

function defaultB2B(): B2BForm {
  const item = newItem('타일 1');
  return {
    unit: 'mm',
    info: { client: '', site: '', date: today(), validDays: '30', company: '', bizNo: '', owner: '', phone: '', address: '' },
    items: [item],
    surfaces: [newSurface('공간 1', item.id, 'mm')],
    money: defaultMoney(),
  };
}

export const defaultState = (): AppState => ({
  mode: 'b2c',
  coef: defaultCoef(),
  b2c: { unit: 'mm', space: defaultSpace(), tile: defaultTile(), money: defaultMoney() },
  b2b: defaultB2B(),
});

/* ---------- 숫자 해석 ---------- */

/** 숫자가 아니면 null. 천 단위 콤마와 앞뒤 공백은 허용한다. */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  const plain = /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : t;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

export function convertLength(text: string, from: Unit, to: Unit): string {
  const v = parseNumber(text);
  if (v === null || from === to) return text;
  return trim(to === 'm' ? v / 1000 : v * 1000);
}

export const convertSpace = <T extends SpaceForm>(s: T, from: Unit, to: Unit): T => ({
  ...s, width: convertLength(s.width, from, to), height: convertLength(s.height, from, to),
});

interface Rule { min: number; max?: number; unit?: string; integer?: boolean; optional?: boolean }
const fmt = (v: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: 3 });

function reader(errors: Errors) {
  return (key: string, text: string, rule: Rule): number => {
    const { min, max = Infinity, unit = '', integer, optional } = rule;
    if (text.trim() === '') {
      if (!optional) errors[key] = '값을 입력해 주세요';
      return NaN;
    }
    const v = parseNumber(text);
    if (v === null) errors[key] = '숫자만 입력해 주세요';
    else if (v < min || v > max) {
      errors[key] = max === Infinity ? `${fmt(min)}${unit} 이상이어야 합니다` : `${fmt(min)}~${fmt(max)}${unit} 사이로 입력해 주세요`;
    } else if (integer && !Number.isInteger(v)) errors[key] = '정수로 입력해 주세요';
    else return v;
    return NaN;
  };
}

const done = <T,>(errors: Errors, value: () => T): Parsed<T> =>
  ({ errors, value: Object.keys(errors).length === 0 ? value() : null });

/* ---------- 검증 ---------- */

const MAX_PRICE = 1e9; // 합계가 안전한 정수 범위를 넘지 않게 하는 상한

export function parseSpace(form: SpaceForm, unit: Unit): Parsed<Surface & { pattern: Pattern }> {
  const errors: Errors = {};
  const read = reader(errors);
  const k = unit === 'm' ? 1000 : 1;
  const side = { min: 100 / k, max: 100000 / k, unit };
  const width = +(read('width', form.width, side) * k).toFixed(3);
  const height = +(read('height', form.height, side) * k).toFixed(3);

  const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const openings: Opening[] = [];
  let area = 0;
  form.openings.forEach((o, i) => {
    const key = (name: string) => `${o.id}.${name}`;
    const len = { min: 1, max: 100000, unit: 'mm' };
    const pos = { min: 0, max: 100000, unit: 'mm', optional: true };
    const w = read(key('width'), o.width, len);
    const h = read(key('height'), o.height, len);
    const xIn = read(key('x'), o.x, pos);
    const yIn = read(key('y'), o.y, pos);
    if (['width', 'height', 'x', 'y'].some((n) => errors[key(n)]) || Number.isNaN(width) || Number.isNaN(height)) return;
    const x = Number.isNaN(xIn) ? (width - w) / 2 : xIn;
    const y = Number.isNaN(yIn) ? 0 : yIn;
    if (w > width) errors[key('width')] = '공간 가로보다 넓습니다';
    else if (x + w > width) errors[key('x')] = '개구부가 공간 오른쪽을 벗어납니다';
    if (h > height) errors[key('height')] = '공간 세로보다 높습니다';
    else if (y + h > height) errors[key('y')] = '개구부가 공간 위쪽을 벗어납니다';
    const box = { x0: x, x1: x + w, y0: y, y1: y + h };
    const hit = placed.findIndex((p) => p && box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0);
    if (hit >= 0) errors[key('all')] = `개구부 ${hit + 1}과 겹칩니다. 위치를 조정해 주세요`;
    placed[i] = box;
    area += w * h;
    openings.push({ width: w, height: h, x, y });
  });
  if (Object.keys(errors).length === 0 && area >= width * height) {
    errors.openings = '개구부가 공간 전체를 덮어 시공할 면적이 없습니다';
  }
  return done(errors, () => ({ width, height, openings, pattern: form.pattern }));
}

export interface TileValues { tile: Tile; joint: number; lossOverride: number | null }

export function parseTile(form: TileForm): Parsed<TileValues> {
  const errors: Errors = {};
  const read = reader(errors);
  const a = read('a', form.a, { min: 10, max: 3000, unit: 'mm' });
  const b = read('b', form.b, { min: 10, max: 3000, unit: 'mm' });
  const thickness = read('thickness', form.thickness, { min: 3, max: 30, unit: 'mm' });
  const perBox = read('perBox', form.perBox, { min: 1, max: 100000, unit: '장', integer: true });
  const unitPrice = read('unitPrice', form.unitPrice, { min: 0, max: MAX_PRICE, unit: '원' });
  const joint = read('joint', form.joint, { min: 0, max: 20, unit: 'mm' });
  const loss = read('loss', form.loss, { min: 0, max: 100, unit: '%', optional: true });
  return done(errors, () => ({
    tile: { a, b, thickness, perBox, unitPrice }, joint, lossOverride: Number.isNaN(loss) ? null : loss / 100,
  }));
}

export function parseMoney(form: MoneyForm) {
  const errors: Errors = {};
  const read = reader(errors);
  const price = { min: 0, max: MAX_PRICE, unit: '원', optional: true };
  const adhesiveBag = read('adhesiveBag', form.adhesiveBag, price);
  const groutBag = read('groutBag', form.groutBag, price);
  const discount = read('discount', form.discount, { min: 0, max: 100, unit: '%', optional: true });
  return done(errors, () => ({
    prices: { adhesiveBag: adhesiveBag || 0, groutBag: groutBag || 0 },
    discountRate: (discount || 0) / 100,
    vatIncluded: form.vatIncluded,
  }));
}

export function parseCoef(form: CoefForm): Parsed<Coefficients> {
  const errors: Errors = {};
  const read = reader(errors);
  const rate = { min: 0, max: 100, unit: '%' };
  const perM2 = { min: 0, max: 100, unit: 'kg' };
  const bag = { min: 0.1, max: 1000, unit: 'kg' };
  const kerfMm = read('kerf', form.kerf, { min: 0, max: 20, unit: 'mm' });
  const spareRate = read('spare', form.spare, rate) / 100;
  const herringboneLossRate = read('herringbone', form.herringbone, rate) / 100;
  const vatRate = read('vat', form.vat, rate) / 100;
  const rates = [
    read('adhesiveSmall', form.adhesiveSmall, perM2),
    read('adhesiveMedium', form.adhesiveMedium, perM2),
    read('adhesiveLarge', form.adhesiveLarge, perM2),
  ];
  const adhesiveBagKg = read('adhesiveBagKg', form.adhesiveBagKg, bag);
  const densityKgPerL = read('groutDensity', form.groutDensity, { min: 0.1, max: 10 });
  const wasteRate = read('groutWaste', form.groutWaste, rate) / 100;
  const groutBagKg = read('groutBagKg', form.groutBagKg, bag);
  return done(errors, () => ({
    jointMm: DEFAULTS.jointMm, kerfMm, spareRate, herringboneLossRate, vatRate,
    adhesive: {
      bagKg: adhesiveBagKg,
      kgPerM2ByMaxSideMm: DEFAULTS.adhesive.kgPerM2ByMaxSideMm.map((r, i) => ({ maxSide: r.maxSide, kgPerM2: rates[i] })),
    },
    grout: { bagKg: groutBagKg, densityKgPerL, wasteRate },
  }));
}

export function parseInfo(form: InfoForm): Parsed<{ validDays: number }> {
  const errors: Errors = {};
  const validDays = reader(errors)('validDays', form.validDays, { min: 1, max: 365, unit: '일', integer: true });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) errors.date = '견적일을 선택해 주세요';
  return done(errors, () => ({ validDays }));
}

/* ---------- 저장 데이터 복원: 형식이 어긋난 값은 기본값으로 바꾼다 ---------- */

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// 기본값과 같은 자료형인 값만 받아들인다.
function merge<T extends object>(base: T, raw: unknown): T {
  const src = obj(raw);
  const out = { ...base } as Raw;
  for (const [k, v] of Object.entries(base)) {
    if (typeof v !== 'object' && typeof src[k] === typeof v) out[k] = src[k];
  }
  return out as T;
}

const toUnit = (v: unknown): Unit => (v === 'm' ? 'm' : 'mm');

function toSpace<T extends SpaceForm>(base: T, raw: unknown): T {
  const src = obj(raw);
  const space = merge(base, raw);
  if (!['straight', 'brick', 'herringbone'].includes(space.pattern)) space.pattern = 'straight';
  space.openings = list(src.openings).map((o) => ({ ...merge(newOpening(), o), id: newId() }));
  return space;
}

export function toB2B(raw: unknown): B2BForm {
  const src = obj(raw);
  const base = defaultB2B();
  const unit = toUnit(src.unit);
  // id는 새로 발급해 중복이나 잘못된 참조를 없앤다.
  const ids = new Map<unknown, string>();
  const items = list(src.items).map((r, i) => {
    const item = { ...merge(newItem(`타일 ${i + 1}`), r), id: newId() };
    ids.set(obj(r).id, item.id);
    return item;
  });
  if (items.length === 0) items.push(base.items[0]);
  const surfaces = list(src.surfaces).map((r, i) => {
    const s = toSpace(newSurface(`공간 ${i + 1}`, items[0].id, unit), r);
    return { ...s, id: newId(), itemId: ids.get(obj(r).itemId) ?? items[0].id };
  });
  return {
    unit, items,
    surfaces: surfaces.length ? surfaces : [newSurface('공간 1', items[0].id, unit)],
    info: merge(base.info, src.info),
    money: merge(base.money, src.money),
  };
}

export const toCoef = (raw: unknown): CoefForm => merge(defaultCoef(), raw);

export function toState(raw: unknown): AppState {
  const src = obj(raw);
  const base = defaultState();
  const b2c = obj(src.b2c);
  return {
    mode: src.mode === 'b2b' ? 'b2b' : 'b2c',
    coef: toCoef(src.coef),
    b2c: {
      unit: toUnit(b2c.unit),
      space: toSpace(base.b2c.space, b2c.space),
      tile: merge(base.b2c.tile, b2c.tile),
      money: merge(base.b2c.money, b2c.money),
    },
    b2b: src.b2b ? toB2B(src.b2b) : base.b2b,
  };
}
