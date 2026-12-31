// 견적서 표, CSV, JSON
import type { BagPrices, Pattern, Quote, QuoteItem, QuoteSurface } from './calc';
import { toB2B, toCoef } from './form';
import type { B2BForm, CoefForm, InfoForm } from './form';
import { int, kg, m2, PATTERN_LABEL, percent, unitWon, won } from './format';

/** 검증을 통과한 견적 한 건. 인쇄와 CSV가 같은 자료를 쓴다. */
export interface QuoteDoc {
  info: InfoForm;
  validDays: number;
  items: (QuoteItem & { name: string })[];
  surfaces: (QuoteSurface & { name: string })[];
  prices: BagPrices;
  discountRate: number;
  vatIncluded: boolean;
  quote: Quote;
}

export interface LineRow { name: string; spec: string; qty: number; unit: string; price: number; amount: number }

export function lineRows({ items, quote, prices }: QuoteDoc): LineRow[] {
  const rows: LineRow[] = quote.lines.map((l) => {
    const item = items.find((i) => i.id === l.id)!;
    const { a, b, thickness, perBox } = item.tile;
    return {
      name: item.name, spec: `${a}×${b}×${thickness}mm, ${perBox}장/박스`,
      qty: l.boxes, unit: '박스', price: l.boxPrice, amount: l.tileCost,
    };
  });
  rows.push({ name: '압착시멘트', spec: '', qty: quote.adhesiveBags, unit: '포', price: prices.adhesiveBag ?? 0, amount: quote.adhesiveCost });
  rows.push({ name: '줄눈제', spec: '', qty: quote.groutBags, unit: '포', price: prices.groutBag ?? 0, amount: quote.groutCost });
  return rows;
}

export interface SurfaceRow { name: string; size: string; netM2: number; item: string; pattern: Pattern; layout: number; subtotal: number }

export function surfaceRows({ items, surfaces, quote }: QuoteDoc): SurfaceRow[] {
  return surfaces.map((s) => {
    const r = quote.surfaces.find((x) => x.id === s.id)!;
    return {
      name: s.name, size: `${s.width}×${s.height}mm`, netM2: r.netM2,
      item: items.find((i) => i.id === s.itemId)?.name ?? '', pattern: s.pattern, layout: r.layout, subtotal: r.subtotal,
    };
  });
}

function csvCell(v: string | number): string {
  if (typeof v === 'number') return String(v);
  // 표 계산 프로그램이 입력 문구를 수식으로 실행하지 않게 한다.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(doc: QuoteDoc): string {
  const { info, quote: q } = doc;
  const rows: (string | number)[][] = [
    ['견적서 (추정치)'],
    ['거래처명', info.client], ['현장명', info.site], ['견적일', info.date], ['유효기간', `견적일로부터 ${doc.validDays}일`],
    ['공급자', info.company], ['사업자등록번호', info.bizNo], ['대표자', info.owner], ['연락처', info.phone], ['주소', info.address],
    [],
    ['품목', '규격', '수량', '단위', '단가(원)', '금액(원)'],
    ...lineRows(doc).map((r) => [r.name, r.spec, r.qty, r.unit, r.price, Math.round(r.amount)]),
    [],
    ['공간', '크기', '시공 면적(m²)', '타일', '시공 방식', '배치 장수', '소계(원)'],
    ...surfaceRows(doc).map((r) => [r.name, r.size, +r.netM2.toFixed(2), r.item, PATTERN_LABEL[r.pattern], r.layout, r.subtotal]),
    [],
    ['소계', Math.round(q.subtotal)],
    ['할인', q.discounted - Math.round(q.subtotal)],
    ['공급가액', q.supply], ['VAT', q.vat], ['합계(VAT 포함)', q.total],
  ];
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/** 메신저에 붙여 넣을 요약 문구 */
export function toText(doc: QuoteDoc): string {
  const { info, items, prices, quote: q } = doc;
  const bags = (count: number, price = 0) => `${int(count)}포${price > 0 ? ` (${won(count * price)})` : ' (단가 별도)'}`;
  const discount = Math.round(q.subtotal) - q.discounted;
  return [
    '[타일 견적 추정치]',
    ...(info.client ? [`거래처: ${info.client}`] : []),
    ...(info.site ? [`현장: ${info.site}`] : []),
    `견적일: ${info.date} (유효기간 ${doc.validDays}일)`,
    '',
    ...surfaceRows(doc).map((s) => `- ${s.name}: ${s.size}, ${m2(s.netM2)}, ${s.item}, ${PATTERN_LABEL[s.pattern]}`),
    '',
    ...q.lines.flatMap((l) => {
      const { name, tile } = items.find((i) => i.id === l.id)!;
      return [
        `${name} ${tile.a}×${tile.b}mm: ${int(l.boxes)}박스 (${won(l.tileCost)})`,
        `  발주 ${int(l.order)}장, 남는 타일 ${int(l.spareTiles)}장, 로스율 ${percent(l.lossRate)}, 낱장 ${unitWon(tile.unitPrice ?? 0)}`,
      ];
    }),
    `압착시멘트: ${kg(q.lines.reduce((x, l) => x + l.adhesiveKg, 0))}, ${bags(q.adhesiveBags, prices.adhesiveBag)}`,
    `줄눈제: ${kg(q.lines.reduce((x, l) => x + l.groutKg, 0))}, ${bags(q.groutBags, prices.groutBag)}`,
    '',
    ...(discount > 0 ? [`할인(${percent(doc.discountRate)}): -${won(discount)}`] : []),
    `공급가액: ${won(q.supply)}`,
    `VAT: ${won(q.vat)}`,
    `합계(VAT 포함): ${won(q.total)}`,
    '※ 최종 발주 전 제품 사양과 시공자 확인이 필요합니다.',
  ].join('\n');
}

const APP = 'tile-calculator';

export const toJson = (b2b: B2BForm, coef: CoefForm) => JSON.stringify({ app: APP, version: 1, coef, b2b }, null, 2);

export function fromJson(text: string): { b2b: B2BForm; coef: CoefForm } {
  let raw: { app?: unknown; version?: unknown; b2b?: unknown; coef?: unknown } | null = null;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('견적 파일을 읽을 수 없습니다. 이 계산기에서 저장한 파일을 선택해 주세요.');
  }
  if (raw?.app !== APP || raw.version !== 1 || !raw.b2b) {
    throw new Error('이 계산기에서 저장한 견적 파일이 아닙니다.');
  }
  return { b2b: toB2B(raw.b2b), coef: toCoef(raw.coef) };
}

export const fileName = (info: InfoForm, ext: string) =>
  `${['견적', info.client || info.site, info.date].filter(Boolean).join('_').replace(/[\\/:*?"<>|\s]+/g, '-')}.${ext}`;
