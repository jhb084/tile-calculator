// 인쇄할 때만 보이는 A4 견적서
import { lineRows, surfaceRows } from '../lib/export';
import type { QuoteDoc } from '../lib/export';
import { int, m2, PATTERN_LABEL, percent, unitWon, won } from '../lib/format';
import { Notes } from './inputs';
import css from './QuoteSheet.module.css';

export function QuoteSheet({ doc }: { doc: QuoteDoc | null }) {
  if (!doc) return <div className={css.sheet}><p>입력값에 오류가 있어 견적서를 만들 수 없습니다. 화면에서 표시된 항목을 고쳐 주세요.</p></div>;
  const { info, quote: q } = doc;
  const pair = (label: string, value: string) => <div><dt>{label}</dt><dd>{value || '-'}</dd></div>;
  const discount = Math.round(q.subtotal) - q.discounted;
  return (
    <article className={css.sheet} aria-label="견적서">
      <h1>견적서</h1>
      <div className={css.parties}>
        <dl>
          {pair('거래처명', info.client)}
          {pair('현장명', info.site)}
          {pair('견적일', info.date)}
          {pair('유효기간', `견적일로부터 ${doc.validDays}일`)}
        </dl>
        <dl>
          {pair('공급자', info.company)}
          {pair('사업자번호', info.bizNo)}
          {pair('대표자', info.owner)}
          {pair('연락처', info.phone)}
          {pair('주소', info.address)}
        </dl>
      </div>
      <p className={css.grand}><span>합계 금액 (VAT 포함, 추정치)</span><span>{won(q.total)}</span></p>

      <h2>품목</h2>
      <table>
        <thead><tr><th>품목</th><th>규격</th><th className={css.num}>수량</th><th className={css.num}>단가</th><th className={css.num}>금액</th></tr></thead>
        <tbody>
          {lineRows(doc).map((r, i) => (
            <tr key={i}>
              <td>{r.name}</td><td>{r.spec}</td><td className={css.num}>{int(r.qty)}{r.unit}</td>
              <td className={css.num}>{r.price > 0 ? unitWon(r.price) : '별도'}</td>
              <td className={css.num}>{r.price > 0 ? won(r.amount) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>공간별 내역</h2>
      <table>
        <thead>
          <tr><th>공간</th><th>크기</th><th className={css.num}>시공 면적</th><th>타일</th><th>시공 방식</th><th className={css.num}>소계</th></tr>
        </thead>
        <tbody>
          {surfaceRows(doc).map((r, i) => (
            <tr key={i}>
              <td>{r.name}</td><td>{r.size}</td><td className={css.num}>{m2(r.netM2)}</td>
              <td>{r.item}</td><td>{PATTERN_LABEL[r.pattern]}</td><td className={css.num}>{won(r.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className={css.totals}>
        <div><span>소계{doc.vatIncluded ? ' (VAT 포함 단가)' : ''}</span><span>{won(q.subtotal)}</span></div>
        {discount > 0 && <div><span>할인 ({percent(doc.discountRate)})</span><span>-{won(discount)}</span></div>}
        <div><span>공급가액</span><span>{won(q.supply)}</span></div>
        <div><span>VAT</span><span>{won(q.vat)}</span></div>
        <div className={css.last}><span>합계</span><span>{won(q.total)}</span></div>
      </div>
      <div className={css.foot}><Notes /></div>
    </article>
  );
}
