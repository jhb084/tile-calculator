import { useMemo, useRef, useState } from 'react';
import { quote } from '../lib/calc';
import type { Coefficients } from '../lib/calc';
import { copyText, download } from '../lib/browser';
import { fileName, fromJson, toCsv, toJson, toText } from '../lib/export';
import type { QuoteDoc } from '../lib/export';
import { convertSpace, newId, newItem, newSurface, parseInfo, parseMoney, parseSpace, parseTile } from '../lib/form';
import type { B2BForm, CoefForm, Errors, InfoForm, ItemForm, SurfaceForm } from '../lib/form';
import { int, kg, m2, percent, unitWon, won } from '../lib/format';
import { Field, Select } from './fields';
import { CoefInputs, LossInput, MoneyInputs, Notes, PatternInput, SpaceInputs, TileInputs, UnitToggle } from './inputs';
import { Preview } from './Preview';
import { QuoteSheet } from './QuoteSheet';
import ui from './ui.module.css';
import css from './B2B.module.css';

interface Props {
  form: B2BForm;
  onChange: (form: B2BForm) => void;
  coefForm: CoefForm;
  onCoef: (form: CoefForm) => void;
  coef: Coefficients | null;
  coefErrors: Errors;
}

const INFO_FIELDS: [Exclude<keyof InfoForm, 'date' | 'validDays'>, string][] = [
  ['company', '상호'], ['bizNo', '사업자등록번호'], ['owner', '대표자'], ['phone', '연락처'], ['address', '주소'],
];

export function B2B({ form, onChange, coefForm, onCoef, coef, coefErrors }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const { items, surfaces, unit, info } = form;

  const spaces = useMemo(() => surfaces.map((s) => parseSpace(s, unit)), [surfaces, unit]);
  const tiles = useMemo(() => items.map((i) => parseTile(i)), [items]);
  const money = useMemo(() => parseMoney(form.money), [form.money]);
  const infoCheck = useMemo(() => parseInfo(info), [info]);

  // 견적 정보(날짜 등)가 틀려도 금액은 계속 보여 준다.
  const calculated = useMemo(() => {
    if (!coef || !money.value || spaces.some((s) => !s.value) || tiles.some((t) => !t.value)) return null;
    const input = {
      ...money.value, coef,
      items: items.map((item, i) => ({ id: item.id, name: item.name.trim() || `타일 ${i + 1}`, ...tiles[i].value! })),
      surfaces: surfaces.map((s, i) => ({ id: s.id, itemId: s.itemId, name: s.name.trim() || `공간 ${i + 1}`, ...spaces[i].value! })),
    };
    return { ...input, quote: quote(input) };
  }, [items, surfaces, tiles, spaces, money, coef]);
  const q = calculated?.quote;
  const doc: QuoteDoc | null = calculated && infoCheck.value ? { ...calculated, info, ...infoCheck.value } : null;

  const patchItem = (id: string, patch: Partial<ItemForm>) =>
    onChange({ ...form, items: items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const patchSurface = (id: string, patch: Partial<SurfaceForm>) =>
    onChange({ ...form, surfaces: surfaces.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const patchInfo = (patch: Partial<InfoForm>) => onChange({ ...form, info: { ...info, ...patch } });

  const duplicate = (s: SurfaceForm) => {
    const copy = { ...s, id: newId(), name: `${s.name} 복사`, openings: s.openings.map((o) => ({ ...o, id: newId() })) };
    const at = surfaces.indexOf(s) + 1;
    onChange({ ...form, surfaces: [...surfaces.slice(0, at), copy, ...surfaces.slice(at)] });
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const next = fromJson(await file.text());
      onChange(next.b2b);
      onCoef(next.coef);
      setMessage(`${file.name} 파일을 불러왔습니다.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '파일을 읽지 못했습니다.');
    }
  };

  const copy = async () => {
    if (!doc) return;
    setMessage((await copyText(toText(doc))) ? '결과를 복사했습니다.' : '복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.');
  };

  const itemOptions = items.map((i, n): [string, string] => [i.id, i.name.trim() || `타일 ${n + 1}`]);

  return (
    <>
      <div className={css.layout}>
        <div>
          <section className={ui.card}>
            <div className={ui.cardHead}><h2>견적 정보</h2></div>
            <div className={ui.grid}>
              <Field type="text" label="거래처명" value={info.client} onChange={(client) => patchInfo({ client })} />
              <Field type="text" label="현장명" value={info.site} onChange={(site) => patchInfo({ site })} />
              <Field type="date" label="견적일" value={info.date} error={infoCheck.errors.date} onChange={(date) => patchInfo({ date })} />
              <Field label="유효기간" suffix="일" value={info.validDays} error={infoCheck.errors.validDays} onChange={(validDays) => patchInfo({ validDays })} />
            </div>
            <details className={ui.details}>
              <summary>공급자 정보</summary>
              <div className={ui.grid}>
                {INFO_FIELDS.map(([key, label]) => (
                  <Field key={key} type="text" label={label} value={info[key]} onChange={(v) => patchInfo({ [key]: v })} />
                ))}
              </div>
            </details>
          </section>

          <section className={ui.card}>
            <div className={ui.cardHead}><h2>타일 품목</h2></div>
            {items.map((item, i) => {
              const line = q?.lines.find((l) => l.id === item.id);
              const users = surfaces.filter((s) => s.itemId === item.id).length;
              const patch = (p: Partial<ItemForm>) => patchItem(item.id, p);
              return (
                <div key={item.id} className={css.entry}>
                  <div className={css.entryHead}>
                    <Field type="text" label="품목명" value={item.name} placeholder={`타일 ${i + 1}`} onChange={(name) => patch({ name })} />
                    {items.length > 1 && (
                      <button type="button" className={ui.button} disabled={users > 0}
                        title={users > 0 ? '이 타일을 쓰는 공간이 있어 삭제할 수 없습니다' : undefined}
                        onClick={() => onChange({ ...form, items: items.filter((x) => x.id !== item.id) })}>품목 삭제</button>
                    )}
                  </div>
                  <TileInputs form={item} errors={tiles[i].errors} onPatch={patch} />
                  <div className={`${ui.grid} ${ui.stack}`}><LossInput form={item} errors={tiles[i].errors} onPatch={patch} /></div>
                  {line && (
                    <div className={css.result}>
                      <span>{int(line.boxes)}박스 (발주 {int(line.order)}장, 남는 타일 {int(line.spareTiles)}장)</span>
                      <span>로스율 {percent(line.lossRate)}</span>
                      <span>압착시멘트 {kg(line.adhesiveKg)}, {int(line.adhesiveBags)}포</span>
                      <span>줄눈제 {kg(line.groutKg)}, {int(line.groutBags)}포</span>
                      <span>박스 {unitWon(line.boxPrice)}, m²당 {won(line.pricePerM2)}</span>
                      <strong>타일 {won(line.tileCost)}</strong>
                    </div>
                  )}
                  {line?.warnings.map((w) => <p key={w} className={`${ui.warning} ${ui.stack}`} role="status">{w}</p>)}
                  {users === 0 && <p className={`${ui.hint} ${ui.stack}`}>이 타일을 쓰는 공간이 없어 견적에서 제외됩니다.</p>}
                </div>
              );
            })}
            <div className={ui.stack}>
              <button type="button" className={ui.button}
                onClick={() => onChange({ ...form, items: [...items, newItem(`타일 ${items.length + 1}`)] })}>타일 품목 추가</button>
            </div>
          </section>

          <section className={ui.card}>
            <div className={ui.cardHead}>
              <h2>공간(면)</h2>
              <UnitToggle value={unit}
                onChange={(u) => onChange({ ...form, unit: u, surfaces: surfaces.map((s) => convertSpace(s, unit, u)) })} />
            </div>
            {surfaces.map((s, i) => {
              const r = q?.surfaces.find((x) => x.id === s.id);
              const space = spaces[i].value;
              const tile = tiles[items.findIndex((x) => x.id === s.itemId)]?.value;
              return (
                <div key={s.id} className={css.entry}>
                  <div className={css.entryHead}>
                    <Field type="text" label="공간 이름" value={s.name} placeholder={`공간 ${i + 1}`} onChange={(name) => patchSurface(s.id, { name })} />
                    <button type="button" className={ui.button} onClick={() => duplicate(s)}>복제</button>
                    <button type="button" className={ui.button} disabled={surfaces.length === 1}
                      onClick={() => onChange({ ...form, surfaces: surfaces.filter((x) => x.id !== s.id) })}>공간 삭제</button>
                  </div>
                  <div className={ui.grid}>
                    <Select label="타일 품목" value={s.itemId} options={itemOptions} onChange={(itemId) => patchSurface(s.id, { itemId })} />
                  </div>
                  <div className={ui.stack}>
                    <PatternInput value={s.pattern} onChange={(pattern) => patchSurface(s.id, { pattern })} />
                  </div>
                  <div className={ui.stack}>
                    <SpaceInputs form={s} unit={unit} errors={spaces[i].errors} photoGuide={i === 0} onPatch={(p) => patchSurface(s.id, p)} />
                  </div>
                  {r && (
                    <div className={css.result}>
                      <span>시공 면적 {m2(r.netM2)}</span>
                      <span>배치 {int(r.layout)}장</span>
                      <strong>소계 {won(r.subtotal)}</strong>
                    </div>
                  )}
                  {space && tile && (
                    <details className={ui.details}>
                      <summary>배치 미리보기</summary>
                      <div className={css.preview}><Preview surface={space} tile={tile.tile} joint={tile.joint} /></div>
                    </details>
                  )}
                </div>
              );
            })}
            <div className={ui.stack}>
              <button type="button" className={ui.button}
                onClick={() => onChange({ ...form, surfaces: [...surfaces, newSurface(`공간 ${surfaces.length + 1}`, items[0].id, unit)] })}>공간 추가</button>
            </div>
          </section>

          <section className={ui.card}>
            <div className={ui.cardHead}><h2>부자재 단가, 할인, VAT</h2></div>
            <MoneyInputs discount form={form.money} errors={money.errors} onPatch={(p) => onChange({ ...form, money: { ...form.money, ...p } })} />
            <details className={ui.details}>
              <summary>계산 계수: 여유율, 소요량</summary>
              <CoefInputs form={coefForm} errors={coefErrors} onChange={onCoef} />
            </details>
          </section>
        </div>

        <div className={css.side}>
          <section className={ui.card} aria-label="견적 합계">
            {q ? (
              <>
                <p className={css.caption}>합계 (VAT 포함, 추정치)</p>
                <p className={css.total} aria-live="polite">{won(q.total)}</p>
                <dl className={css.rows}>
                  <div><dt>타일</dt><dd>{int(q.boxes)}박스</dd></div>
                  <div><dt>압착시멘트</dt><dd>{int(q.adhesiveBags)}포</dd></div>
                  <div><dt>줄눈제</dt><dd>{int(q.groutBags)}포</dd></div>
                  <div><dt>시공 면적</dt><dd>{m2(q.netM2)}</dd></div>
                  <div><dt>소계</dt><dd>{won(q.subtotal)}</dd></div>
                  <div><dt>할인</dt><dd>{won(q.discounted - Math.round(q.subtotal))}</dd></div>
                  <div><dt>공급가액</dt><dd>{won(q.supply)}</dd></div>
                  <div><dt>VAT</dt><dd>{won(q.vat)}</dd></div>
                </dl>
                <p className={ui.hint}>공간별 소계는 품목별 합산 금액을 필요 장수와 면적 비율로 나눈 값입니다.</p>
              </>
            ) : <p className={ui.warning} role="status">입력값을 확인해 주세요. 표시된 항목을 고치면 바로 계산합니다.</p>}
            {q && !doc && <p className={`${ui.warning} ${ui.stack}`} role="status">견적일과 유효기간을 확인하면 견적서를 인쇄할 수 있습니다.</p>}
            <div className={`${ui.actions} ${ui.stack}`}>
              <button type="button" className={`${ui.button} ${ui.primary}`} disabled={!doc} onClick={() => window.print()}>견적서 인쇄 / PDF 저장</button>
              <button type="button" className={ui.button} disabled={!doc} onClick={copy}>결과 복사</button>
              <button type="button" className={ui.button} disabled={!doc}
                onClick={() => doc && download(fileName(info, 'csv'), toCsv(doc), 'text/csv;charset=utf-8')}>엑셀용 파일 저장(CSV)</button>
              <button type="button" className={ui.button}
                onClick={() => download(fileName(info, 'json'), toJson(form, coefForm), 'application/json')}>견적 파일 저장</button>
              <button type="button" className={ui.button} onClick={() => fileRef.current?.click()}>견적 파일 불러오기</button>
              <input ref={fileRef} className={css.file} type="file" accept=".json,application/json" tabIndex={-1} aria-label="불러올 견적 파일"
                onChange={(e) => {
                  void importFile(e.target.files?.[0]);
                  e.target.value = ''; // 같은 파일을 다시 골라도 동작하도록
                }} />
            </div>
            <p className={`${ui.hint} ${ui.stack}`}>견적 파일을 불러오면 지금 견적과 계산 계수가 파일 내용으로 바뀝니다. 입력값은 이 브라우저에 자동 저장됩니다.</p>
            <p role="status">{message}</p>
          </section>
          <section className={ui.card}><Notes /></section>
        </div>
      </div>
      <div className={css.bar} aria-hidden="true">
        {q ? <><span>{int(q.boxes)}박스</span><span>총 {won(q.total)}</span></> : <span>입력값을 확인해 주세요</span>}
      </div>
      <QuoteSheet doc={doc} />
    </>
  );
}
