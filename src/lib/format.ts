import type { Pattern } from './calc';

const ko = (digits: number) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: digits });
const f0 = ko(0);
const f1 = ko(1);
const f2 = ko(2);

export const int = (v: number) => f0.format(v);
export const won = (v: number) => `${f0.format(Math.round(v))}원`;
/** 단가는 소수로 입력할 수 있어 둘째 자리까지 보여 준다. */
export const unitWon = (v: number) => `${f2.format(v)}원`;
export const kg = (v: number) => `${f2.format(v)}kg`;
export const m2 = (v: number) => `${f2.format(v)}m²`;
export const pyeong = (v: number) => `${f1.format(v / 3.305785)}평`;
export const percent = (v: number) => `${f1.format(v * 100)}%`;

export const PATTERN_LABEL: Record<Pattern, string> = {
  straight: '정배열',
  brick: '벽돌쌓기',
  herringbone: '헤링본',
};
