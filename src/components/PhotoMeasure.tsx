import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { boxToOpening, isValidQuad, wallProjection } from '../lib/calc';
import type { Point, Quad, WallBox } from '../lib/calc';
import { newId, parseSpace } from '../lib/form';
import type { OpeningForm, SpaceForm, Unit } from '../lib/form';
import { int } from '../lib/format';
import ui from './ui.module.css';
import css from './PhotoMeasure.module.css';

type Box = WallBox & { id: string };
interface Photo { url: string; name: string; width: number; height: number }
interface Props { form: SpaceForm; unit: Unit; guideOpen: boolean; onApply: (openings: OpeningForm[]) => void }

const CORNERS = ['왼쪽 위', '오른쪽 위', '오른쪽 아래', '왼쪽 아래'];
// 문·창 모서리마다 움직일 변. CORNERS와 같은 순서
const SIDES: ['x0' | 'x1', 'y0' | 'y1'][] = [['x0', 'y1'], ['x1', 'y1'], ['x1', 'y0'], ['x0', 'y0']];
const LENS = 130; // 돋보기 지름(px)
const ZOOM = 3;

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
const points = (list: Point[]) => list.map((p) => `${p.x},${p.y}`).join(' ');

const newBox = (): Box => ({ id: newId(), x0: 0.35, x1: 0.65, y0: 0.25, y1: 0.7 });

const Guide = ({ open }: { open: boolean }) => (
  <details className={css.guide} open={open}>
    <summary>사진 찍는 법과 주의할 점</summary>
    <h3>사진 찍는 법</h3>
    <ol>
      <li>휴대폰 <strong>1배</strong>로, <strong>벽 네 모서리가 다 보이게</strong>, 되도록 정면에서 찍습니다. 0.5배 광각은 가장자리가 휘어 오차가 커집니다.</li>
      <li>사진 위의 점을 끌어 대략 맞춘 뒤 <strong>화살표 버튼</strong>으로 마무리합니다.</li>
      <li>나온 문·창 치수를 줄자로 잰 값과 비교합니다. 처음에는 치수를 아는 벽으로 시험해 보세요.</li>
    </ol>
    <h3>꼭 알아 두세요</h3>
    <ul>
      <li><strong>벽 가로·세로는 반드시 줄자로 재서 입력하세요.</strong> 이 값이 틀리면 문·창 치수도 같은 비율로 틀어집니다.</li>
      <li>사진에서 나온 치수는 <strong>추정치</strong>입니다. 문틀에 딱 맞춰야 하는 곳은 줄자로 다시 확인하세요.</li>
      <li>사진은 휴대폰 밖으로 전송되지 않고 저장되지도 않습니다. 치수만 견적에 남습니다.</li>
    </ul>
  </details>
);

/** 한 번에 옮기는 거리(사진 픽셀). 휴대폰 화면의 1픽셀보다 잘게 움직인다. */
const nudgeStep = (photo: Photo) => photo.width / 1500;
const NUDGES: [string, string, number, number][] = [['왼쪽', '←', -1, 0], ['위쪽', '↑', 0, -1], ['아래쪽', '↓', 0, 1], ['오른쪽', '→', 1, 0]];

/** 끌거나 방향키로 옮기는 점 */
function Handle({ at, photo, label, tone, selected, onSelect, onMove, onAim }: {
  at: Point; photo: Photo; label: string; tone: 'wall' | 'opening'; selected: boolean; onSelect: () => void;
  onMove: (p: Point) => void; onAim: (p: Point | null) => void;
}) {
  const grab = useRef<Point | null>(null); // 누른 곳과 점 중심의 차이
  const toPhoto = (e: PointerEvent<HTMLButtonElement>): Point => {
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * photo.width, y: ((e.clientY - r.top) / r.height) * photo.height };
  };
  const move = (p: Point) => {
    const next = { x: clamp(p.x, photo.width), y: clamp(p.y, photo.height) };
    onMove(next);
    onAim(next);
  };
  const end = () => {
    grab.current = null;
    onAim(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const step = nudgeStep(photo) * (e.shiftKey ? 10 : 1);
    onSelect();
    move({ x: at.x + by[0] * step, y: at.y + by[1] * step });
  };
  return (
    <button type="button" className={`${css.handle} ${css[tone]} ${selected ? css.selected : ''}`} aria-label={`${label}, 끌거나 방향키로 이동`}
      style={{ left: `${(at.x / photo.width) * 100}%`, top: `${(at.y / photo.height) * 100}%` }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = toPhoto(e);
        grab.current = { x: at.x - p.x, y: at.y - p.y };
        onSelect();
        onAim(at);
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        const p = toPhoto(e);
        move({ x: p.x + grab.current.x, y: p.y + grab.current.y });
      }}
      onPointerUp={end} onPointerCancel={end} onBlur={end} onKeyDown={onKeyDown} />
  );
}

export function PhotoMeasure({ form, unit, guideOpen, onApply }: Props) {
  const inputId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [quad, setQuad] = useState<Quad | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [step, setStep] = useState<'wall' | 'opening'>('wall');
  const [aim, setAim] = useState<Point | null>(null);
  const [picked, setPicked] = useState<{ box: string | null; corner: number } | null>(null); // box가 null이면 벽 모서리
  const [message, setMessage] = useState('');
  const url = photo?.url;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const wall = parseSpace({ ...form, openings: [] }, unit).value;

  const open = (file: File | undefined) => {
    if (!file || !wall) return;
    setMessage('');
    const next = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: width, naturalHeight: height } = img;
      const at = (x: number, y: number) => ({ x: width * x, y: height * y });
      setPhoto({ url: next, name: file.name, width, height });
      setQuad([at(0.12, 0.12), at(0.88, 0.12), at(0.88, 0.88), at(0.12, 0.88)]);
      // 이미 입력한 문·창은 사진 위에 올려 다듬게 한다. 벽을 벗어나는 등 잘못된 것은 뺀다.
      const valid = form.openings.flatMap((o) => parseSpace({ ...form, openings: [o] }, unit).value?.openings ?? []);
      setBoxes(valid.map((o) => ({
        id: newId(),
        x0: o.x! / wall.width, x1: (o.x! + o.width) / wall.width,
        y0: o.y! / wall.height, y1: (o.y! + o.height) / wall.height,
      })));
      setStep('wall');
    };
    img.onerror = () => {
      URL.revokeObjectURL(next);
      setMessage('이 사진은 열 수 없습니다. JPG나 PNG 사진을 선택해 주세요.');
    };
    img.src = next;
  };

  const go = (next: 'wall' | 'opening') => {
    setStep(next);
    if (next === 'opening' && boxes.length === 0) setBoxes([newBox()]);
    setPicked(null);
    setAim(null);
  };

  const close = (text = '') => {
    setPicked(null);
    setPhoto(null);
    setQuad(null);
    setBoxes([]);
    setAim(null);
    setMessage(text);
  };

  if (!photo || !quad) {
    return (
      <div className={`${css.panel} ${ui.stack}`}>
        <p className={css.title}>사진으로 문·창 치수 구하기</p>
        <input id={inputId} className={css.file} type="file" accept="image/*" disabled={!wall}
          onChange={(e) => {
            open(e.target.files?.[0]);
            e.target.value = '';
          }} />
        <label htmlFor={inputId} className={`${ui.button} ${ui.primary} ${css.pick}`} aria-disabled={!wall}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M3 7h4l2-3h6l2 3h4v13H3z" /><circle cx="12" cy="13" r="4" />
          </svg>
          사진 추가
        </label>
        <p className={wall ? ui.hint : ui.error} role="status">
          {message || (wall ? '벽 사진을 찍거나 고르면 문·창의 크기와 위치를 구합니다.' : '위의 공간 가로·세로를 먼저 바르게 입력해 주세요.')}
        </p>
        <Guide open={guideOpen} />
      </div>
    );
  }

  const quadOk = isValidQuad(quad);
  const view = quadOk ? wallProjection(quad) : null;
  const outline = (b: WallBox) => SIDES.map(([x, y]) => view!.toPhoto({ x: b[x], y: b[y] }));

  const drafts: OpeningForm[] = wall ? boxes.map((b) => {
    const o = boxToOpening(b, wall);
    return { id: b.id, width: String(o.width), height: String(o.height), x: String(o.x), y: String(o.y) };
  }) : [];
  const check = parseSpace({ ...form, openings: drafts }, unit);
  const problem = !wall ? '공간 가로·세로를 먼저 바르게 입력해 주세요.' : Object.values(check.errors)[0];

  const moveCorner = (i: number, p: Point) => setQuad(quad.map((q, n) => (n === i ? p : q)) as Quad);
  const moveBox = (id: string, i: number, p: Point) => {
    const at = view?.toWall(p);
    if (!at) return;
    const [x, y] = SIDES[i];
    setBoxes(boxes.map((b) => (b.id === id ? { ...b, [x]: clamp(at.x, 1), [y]: clamp(at.y, 1) } : b)));
  };

  // 미세 조정할 점의 현재 위치
  const pickedBox = picked?.box ? boxes.find((b) => b.id === picked.box) : undefined;
  const pickedAt = !picked ? null : picked.box === null ? quad[picked.corner] : pickedBox && view ? outline(pickedBox)[picked.corner] : null;
  const nudge = (dx: number, dy: number) => {
    if (!picked || !pickedAt) return;
    const by = nudgeStep(photo);
    const p = { x: clamp(pickedAt.x + dx * by, photo.width), y: clamp(pickedAt.y + dy * by, photo.height) };
    if (picked.box === null) moveCorner(picked.corner, p);
    else moveBox(picked.box, picked.corner, p);
    setAim(p);
  };

  const lens = () => {
    const size = stage.current?.getBoundingClientRect();
    if (!aim || !size) return null;
    const x = (aim.x / photo.width) * size.width;
    const y = (aim.y / photo.height) * size.height;
    // 손가락과 버튼을 가리지 않게 사진 안에서 점의 반대쪽에 둔다.
    const left = x < size.width / 2 ? Math.max(0, size.width - LENS) : 0;
    const top = clamp(y - LENS / 2, Math.max(0, size.height - LENS));
    return (
      <div className={css.lens} aria-hidden="true" style={{
        width: LENS, height: LENS, top, left,
        backgroundImage: `url("${photo.url}")`,
        backgroundSize: `${size.width * ZOOM}px ${size.height * ZOOM}px`,
        backgroundPosition: `${LENS / 2 - x * ZOOM}px ${LENS / 2 - y * ZOOM}px`,
      }} />
    );
  };

  return (
    <div className={`${css.panel} ${ui.stack}`}>
      <p className={css.title}>{step === 'wall' ? '1. 벽의 네 모서리에 점을 맞추세요' : '2. 문·창의 모서리에 점을 맞추세요'}</p>
      <p className={ui.hint}>
        {step === 'wall'
          ? '타일을 붙일 벽의 끝점입니다. 0.5배 광각 사진은 가장자리가 휘어 오차가 커집니다.'
          : '문·창 테두리가 벽과 만나는 선에 맞추세요. 벽 끝에서 20mm 이내는 끝에 붙은 것으로 봅니다.'}
      </p>
      <div ref={stage} className={css.stage} style={{ maxWidth: `calc(75vh * ${photo.width / photo.height})` }}>
        <img src={photo.url} alt="치수를 구할 벽 사진" draggable={false} />
        <svg viewBox={`0 0 ${photo.width} ${photo.height}`} preserveAspectRatio="none" aria-hidden="true">
          <polygon points={points(quad)} className={css.wallLine} />
          {step === 'opening' && view && boxes.map((b) => <polygon key={b.id} points={points(outline(b))} className={css.openingLine} />)}
        </svg>
        {step === 'wall' && quad.map((p, i) => (
          <Handle key={i} at={p} photo={photo} tone="wall" label={`벽 ${CORNERS[i]} 모서리`}
            selected={picked?.box === null && picked.corner === i} onSelect={() => setPicked({ box: null, corner: i })} onMove={(q) => moveCorner(i, q)} onAim={setAim} />
        ))}
        {step === 'opening' && view && boxes.map((b, n) => outline(b).map((p, i) => (
          <Handle key={`${b.id}-${i}`} at={p} photo={photo} tone="opening" label={`문·창 ${n + 1} ${CORNERS[i]} 모서리`}
            selected={picked?.box === b.id && picked.corner === i} onSelect={() => setPicked({ box: b.id, corner: i })}
            onMove={(q) => moveBox(b.id, i, q)} onAim={setAim} />
        )))}
        {lens()}
      </div>
      <div className={css.nudge} role="group" aria-label="선택한 점 미세 조정">
        <span>{pickedAt ? `${CORNERS[picked!.corner]} 점 미세 조정` : '점을 누르면 조금씩 옮길 수 있습니다'}</span>
        {NUDGES.map(([name, arrow, dx, dy]) => (
          <button key={name} type="button" className={ui.button} disabled={!pickedAt} aria-label={`${name}으로 조금 이동`} onClick={() => nudge(dx, dy)}>{arrow}</button>
        ))}
      </div>

      {step === 'wall' ? (
        <>
          {!quadOk && <p className={ui.error} role="alert">벽 모서리의 위치가 서로 엇갈렸습니다. 네 점을 벽 모양대로 놓아 주세요.</p>}
          <div className={ui.actions}>
            <button type="button" className={`${ui.button} ${ui.primary}`} disabled={!quadOk} onClick={() => go('opening')}>다음: 문·창 맞추기</button>
            <button type="button" className={ui.button} onClick={() => close()}>취소</button>
          </div>
        </>
      ) : (
        <>
          <ul className={css.list}>
            {drafts.map((d, i) => (
              <li key={d.id}>
                <span>
                  <strong>문·창 {i + 1}: {int(+d.width)} × {int(+d.height)}mm</strong><br />
                  왼쪽에서 {int(+d.x)}mm, 바닥에서 {int(+d.y)}mm
                </span>
                <button type="button" className={ui.button} aria-label={`사진의 문·창 ${i + 1} 삭제`}
                  onClick={() => setBoxes(boxes.filter((b) => b.id !== d.id))}>삭제</button>
              </li>
            ))}
          </ul>
          {boxes.length === 0 && <p className={ui.hint}>아래 ‘문·창 하나 더’ 버튼으로 문이나 창을 추가하세요.</p>}
          {problem && <p className={ui.error} role="alert">{problem}</p>}
          <div className={ui.actions}>
            <button type="button" className={ui.button}
              onClick={() => setBoxes([...boxes, newBox()])}>문·창 하나 더</button>
            <button type="button" className={ui.button} onClick={() => go('wall')}>벽 모서리 다시 맞추기</button>
          </div>
          <div className={ui.actions}>
            <button type="button" className={`${ui.button} ${ui.primary}`} disabled={!!problem || boxes.length === 0}
              onClick={() => {
                onApply(drafts);
                close('사진에서 구한 치수를 넣었습니다. 추정치이므로 중요한 치수는 줄자로 확인해 주세요.');
              }}>이 치수로 넣기</button>
            <button type="button" className={ui.button} onClick={() => close()}>취소</button>
          </div>
        </>
      )}
    </div>
  );
}
