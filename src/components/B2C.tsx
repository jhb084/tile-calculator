import { useMemo, useState } from 'react';
import { estimate, netArea } from '../lib/calc';
import type { Coefficients } from '../lib/calc';
import { convertSpace, parseMoney, parseSpace, parseTile } from '../lib/form';
import type { B2CForm, CoefForm, Errors } from '../lib/form';
import { copyText } from '../lib/browser';
import { int, kg, m2, PATTERN_LABEL, percent, pyeong, unitWon, won } from '../lib/format';
import { CoefInputs, LossInput, MoneyInputs, Notes, PatternInput, SpaceInputs, TileInputs, UnitToggle } from './inputs';
import { Preview } from './Preview';
import ui from './ui.module.css';
import css from './B2C.module.css';

interface Props {
  form: B2CForm;
  onChange: (form: B2CForm) => void;
  coefForm: CoefForm;
  onCoef: (form: CoefForm) => void;
  coef: Coefficients | null;
  coefErrors: Errors;
}

export function B2C({ form, onChange, coefForm, onCoef, coef, coefErrors }: Props) {
  const [copied, setCopied] = useState('');
  const space = useMemo(() => parseSpace(form.space, form.unit), [form.space, form.unit]);
  const tile = useMemo(() => parseTile(form.tile), [form.tile]);
  const money = useMemo(() => parseMoney({ ...form.money, discount: '' }), [form.money]);
  const result = useMemo(() => {
    if (!space.value || !tile.value || !money.value || !coef) return null;
    return estimate({ surfaces: [space.value], pattern: space.value.pattern, ...tile.value, ...money.value, coef });
  }, [space, tile, money, coef]);

  const rows: [string, string][] = result ? [
    ['발주 장수', `${int(result.order)}장`],
    ['남는 타일', `${int(result.spareTiles)}장`],
    ['예상 로스율', percent(result.lossRate)],
    ['압착시멘트', `${kg(result.adhesiveKg)} · ${int(result.adhesiveBags)}포`],
    ['줄눈제', `${kg(result.groutKg)} · ${int(result.groutBags)}포`],
    ['타일 낱장 단가', unitWon(tile.value!.tile.unitPrice ?? 0)],
    ['박스 단가', unitWon(result.boxPrice)],
    ['m²당 단가', won(result.pricePerM2)],
    ['타일 금액', won(result.tileCost)],
    ['부자재 금액', result.adhesiveCost + result.groutCost > 0 ? won(result.adhesiveCost + result.groutCost) : '단가 미입력'],
    ['공급가액', won(result.supply)],
    ['VAT', won(result.vat)],
  ] : [];

  const copy = async () => {
    if (!result || !space.value || !tile.value) return;
    const { width, height, pattern } = space.value;
    const { a, b } = tile.value.tile;
    const text = [
      '[타일 견적 추정치]',
      `공간: ${int(width)} × ${int(height)}mm (시공 면적 ${m2(result.netM2)})`,
      `타일: ${a} × ${b}mm, ${PATTERN_LABEL[pattern]}`,
      `필요 박스 수: ${int(result.boxes)}박스`,
      ...rows.map(([k, v]) => `${k}: ${v}`),
      `총 견적 금액(VAT 포함): ${won(result.total)}`,
      '※ 최종 발주 전 제품 사양과 시공자 확인이 필요합니다.',
    ].join('\n');
    setCopied((await copyText(text)) ? '결과를 복사했습니다.' : '복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.');
    setTimeout(() => setCopied(''), 4000);
  };

  return (
    <>
      <div className={css.layout}>
        <div>
          <section className={ui.card}>
            <div className={ui.cardHead}>
              <h2>공간 크기</h2>
              <UnitToggle value={form.unit}
                onChange={(unit) => onChange({ ...form, unit, space: convertSpace(form.space, form.unit, unit) })} />
            </div>
            <SpaceInputs form={form.space} unit={form.unit} errors={space.errors}
              onPatch={(p) => onChange({ ...form, space: { ...form.space, ...p } })} />
            <p className={`${ui.hint} ${ui.stack}`}>
              {space.value && <>시공 면적 {m2(netArea(space.value))}(헤베), 약 {pyeong(netArea(space.value))}. </>}
              1헤베는 1m², 1평은 약 3.3m²입니다.
            </p>
          </section>
          <section className={ui.card}>
            <div className={ui.cardHead}><h2>시공 방식</h2></div>
            <PatternInput value={form.space.pattern} onChange={(pattern) => onChange({ ...form, space: { ...form.space, pattern } })} />
          </section>
          <section className={ui.card}>
            <div className={ui.cardHead}><h2>타일</h2></div>
            <TileInputs form={form.tile} errors={tile.errors} onPatch={(p) => onChange({ ...form, tile: { ...form.tile, ...p } })} />
            <details className={ui.details}>
              <summary>고급 설정: 부자재 단가, 여유율, 소요량</summary>
              <div className={ui.grid}>
                <LossInput form={form.tile} errors={tile.errors} onPatch={(p) => onChange({ ...form, tile: { ...form.tile, ...p } })} />
              </div>
              <div className={ui.stack}>
                <MoneyInputs form={form.money} errors={money.errors} onPatch={(p) => onChange({ ...form, money: { ...form.money, ...p } })} />
              </div>
              <div className={ui.stack}>
                <CoefInputs form={coefForm} errors={coefErrors} onChange={onCoef} />
              </div>
            </details>
          </section>
        </div>

        <div className={css.results}>
          <section className={ui.card} aria-label="계산 결과">
            {result ? (
              <>
                <p className={css.caption}>필요 박스 수 (추정치)</p>
                <p className={css.boxes} aria-live="polite"><strong>{int(result.boxes)}</strong><span>박스</span></p>
                {result.warnings.map((w) => <p key={w} className={`${ui.warning} ${ui.stack}`} role="status">{w}</p>)}
                <dl className={css.rows}>
                  {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                  <div className={css.total}><dt>총 견적 금액<br /><small>VAT 포함</small></dt><dd>{won(result.total)}</dd></div>
                </dl>
                <div className={`${ui.actions} ${ui.stack}`}>
                  <button type="button" className={`${ui.button} ${ui.primary}`} onClick={copy}>결과 복사</button>
                </div>
                <p className={ui.hint} role="status">{copied}</p>
              </>
            ) : <p className={ui.warning} role="status">입력값을 확인해 주세요. 표시된 항목을 고치면 바로 계산합니다.</p>}
          </section>
          {space.value && tile.value && (
            <section className={ui.card}>
              <div className={ui.cardHead}><h2>배치 미리보기</h2></div>
              <Preview surface={space.value} tile={tile.value.tile} joint={tile.value.joint} />
            </section>
          )}
          <section className={ui.card}><Notes /></section>
        </div>
      </div>
      <div className={css.bar} aria-hidden="true">
        {result ? <><span>{int(result.boxes)}박스</span><span>총 {won(result.total)}</span></> : <span>입력값을 확인해 주세요</span>}
      </div>
    </>
  );
}
