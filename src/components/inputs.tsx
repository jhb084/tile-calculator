// 견적 화면의 입력 묶음
import { defaultCoef, newOpening, PRESETS } from '../lib/form';
import type { CoefForm, Errors, MoneyForm, OpeningForm, SpaceForm, TileForm, Unit } from '../lib/form';
import type { Pattern } from '../lib/calc';
import { PATTERN_LABEL } from '../lib/format';
import { Field, Segment, Select } from './fields';
import { PhotoMeasure } from './PhotoMeasure';
import ui from './ui.module.css';

type Patch<T> = (patch: Partial<T>) => void;

export const UnitToggle = ({ value, onChange }: { value: Unit; onChange: (u: Unit) => void }) => (
  <Segment label="공간 크기 단위" value={value} options={[['mm', 'mm'], ['m', 'm']]} onChange={onChange} />
);

export function SpaceInputs({ form, unit, errors, photoGuide, onPatch }: {
  form: SpaceForm; unit: Unit; errors: Errors; photoGuide: boolean; onPatch: Patch<SpaceForm>;
}) {
  const patchOpening = (id: string, patch: Partial<OpeningForm>) =>
    onPatch({ openings: form.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  return (
    <>
      <div className={ui.grid}>
        <Field label="공간 가로" suffix={unit} value={form.width} error={errors.width} onChange={(width) => onPatch({ width })} />
        <Field label="공간 세로" suffix={unit} value={form.height} error={errors.height} onChange={(height) => onPatch({ height })} />
      </div>
      <PhotoMeasure form={form} unit={unit} guideOpen={photoGuide} onApply={(openings) => onPatch({ openings })} />
      {form.openings.map((o, i) => {
        const field = (key: 'width' | 'height' | 'x' | 'y', label: string, placeholder?: string) => (
          <Field label={label} suffix="mm" value={o[key]} placeholder={placeholder}
            error={errors[`${o.id}.${key}`]} onChange={(v) => patchOpening(o.id, { [key]: v })} />
        );
        return (
          <div key={o.id} className={ui.opening}>
            <div className={ui.openingHead}>
              <span>개구부 {i + 1}</span>
              <button type="button" className={ui.button} aria-label={`개구부 ${i + 1} 삭제`}
                onClick={() => onPatch({ openings: form.openings.filter((x) => x.id !== o.id) })}>삭제</button>
            </div>
            <div className={ui.grid}>
              {field('width', '개구부 가로')}
              {field('height', '개구부 세로')}
              {field('x', '왼쪽에서 거리', '가운데')}
              {field('y', '바닥에서 거리', '0')}
            </div>
            {errors[`${o.id}.all`] && <p className={ui.error} role="alert">{errors[`${o.id}.all`]}</p>}
          </div>
        );
      })}
      {errors.openings && <p className={ui.error} role="alert">{errors.openings}</p>}
      <div className={ui.stack}>
        <button type="button" className={ui.button} onClick={() => onPatch({ openings: [...form.openings, newOpening()] })}>
          문·창 직접 추가
        </button>
      </div>

    </>
  );
}

export const PatternInput = ({ value, onChange }: { value: Pattern; onChange: (p: Pattern) => void }) => (
  <Segment label="시공 방식" value={value} onChange={onChange}
    options={(Object.keys(PATTERN_LABEL) as Pattern[]).map((p) => [p, PATTERN_LABEL[p]])} />
);

export function TileInputs({ form, errors, onPatch }: { form: TileForm; errors: Errors; onPatch: Patch<TileForm> }) {
  const size = `${form.a.trim()}x${form.b.trim()}`;
  return (
    <div className={ui.grid}>
      <Select label="규격 선택" value={PRESETS.includes(size) ? size : ''}
        options={[['', '직접 입력'], ...PRESETS.map((p): [string, string] => [p, p.replace('x', ' × ')])]}
        onChange={(v) => {
          const [a, b] = v.split('x');
          if (b) onPatch({ a, b });
        }} />
      <Field label="타일 가로" suffix="mm" value={form.a} error={errors.a} onChange={(a) => onPatch({ a })} />
      <Field label="타일 세로" suffix="mm" value={form.b} error={errors.b} onChange={(b) => onPatch({ b })} />
      <Field label="타일 두께" suffix="mm" value={form.thickness} error={errors.thickness} onChange={(thickness) => onPatch({ thickness })} />
      <Field label="줄눈 폭" suffix="mm" value={form.joint} error={errors.joint} onChange={(joint) => onPatch({ joint })} />
      <Field label="박스당 장수" suffix="장" value={form.perBox} error={errors.perBox}
        hint="제품 포장 표기를 확인하세요" onChange={(perBox) => onPatch({ perBox })} />
      <Field label="타일 낱장 단가" suffix="원/장" value={form.unitPrice} error={errors.unitPrice} onChange={(unitPrice) => onPatch({ unitPrice })} />
    </div>
  );
}

export const LossInput = ({ form, errors, onPatch }: { form: TileForm; errors: Errors; onPatch: Patch<TileForm> }) => (
  <Field label="로스율 직접 입력" suffix="%" value={form.loss} error={errors.loss} placeholder="자동"
    hint="비워 두면 자동 계산" onChange={(loss) => onPatch({ loss })} />
);

export function MoneyInputs({ form, errors, onPatch, discount }: {
  form: MoneyForm; errors: Errors; onPatch: Patch<MoneyForm>; discount?: boolean;
}) {
  return (
    <div className={ui.grid}>
      <Field label="압착시멘트 단가" suffix="원/포" value={form.adhesiveBag} error={errors.adhesiveBag} placeholder="0"
        onChange={(adhesiveBag) => onPatch({ adhesiveBag })} />
      <Field label="줄눈제 단가" suffix="원/포" value={form.groutBag} error={errors.groutBag} placeholder="0"
        onChange={(groutBag) => onPatch({ groutBag })} />
      {discount && (
        <Field label="할인율" suffix="%" value={form.discount} error={errors.discount} onChange={(v) => onPatch({ discount: v })} />
      )}
      <Select label="입력 단가의 VAT" value={form.vatIncluded ? 'in' : 'ex'}
        options={[['ex', '별도 (VAT 가산)'], ['in', '포함']]} onChange={(v) => onPatch({ vatIncluded: v === 'in' })} />
    </div>
  );
}

const COEF_FIELDS: [keyof CoefForm, string, string][] = [
  ['spare', '파손 여유율', '%'],
  ['herringbone', '헤링본 로스율', '%'],
  ['kerf', '톱날 손실(kerf)', 'mm'],
  ['adhesiveSmall', '압착시멘트: 긴 변 300 이하', 'kg/m²'],
  ['adhesiveMedium', '압착시멘트: 긴 변 600 이하', 'kg/m²'],
  ['adhesiveLarge', '압착시멘트: 긴 변 600 초과', 'kg/m²'],
  ['adhesiveBagKg', '압착시멘트 포장', 'kg/포'],
  ['groutDensity', '줄눈제 비중', 'kg/L'],
  ['groutWaste', '줄눈제 손실률', '%'],
  ['groutBagKg', '줄눈제 포장', 'kg/포'],
  ['vat', 'VAT 세율', '%'],
];

export function CoefInputs({ form, errors, onChange }: { form: CoefForm; errors: Errors; onChange: (c: CoefForm) => void }) {
  return (
    <>
      <p className={ui.hint}>소요량은 흙손 톱니, 바탕면, 제품에 따라 달라집니다.</p>
      <div className={`${ui.grid} ${ui.stack}`}>
        {COEF_FIELDS.map(([key, label, suffix]) => (
          <Field key={key} label={label} suffix={suffix} value={form[key]} error={errors[key]}
            onChange={(v) => onChange({ ...form, [key]: v })} />
        ))}
      </div>
      <div className={ui.stack}>
        <button type="button" className={ui.button} onClick={() => onChange(defaultCoef())}>계수 기본값으로</button>
      </div>
    </>
  );
}

export const Notes = () => (
  <ul className={ui.notes}>
    <li><strong>모든 수량과 금액은 추정치입니다.</strong> 최종 발주 전에 제품 사양과 시공자 확인이 필요합니다.</li>
    <li>왼쪽 아래 모서리에서 시작하는 배치 기준입니다. 중앙 정렬 시공은 타일이 더 들 수 있습니다.</li>
    <li>잘린 조각의 재사용은 무늬 방향과 엣지 마감을 고려하지 않습니다.</li>
  </ul>
);
