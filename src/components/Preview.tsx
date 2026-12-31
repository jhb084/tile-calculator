import { memo, useId, useMemo } from 'react';
import { herringbonePreview, previewCells } from '../lib/calc';
import type { Pattern, Surface, Tile } from '../lib/calc';
import { PATTERN_LABEL } from '../lib/format';
import ui from './ui.module.css';

interface Props { surface: Surface & { pattern: Pattern }; tile: Tile; joint: number }

export const Preview = memo(function Preview({ surface, tile, joint }: Props) {
  const clip = useId();
  const herringbone = surface.pattern === 'herringbone';
  const p = useMemo(
    () => (herringbone ? herringbonePreview(surface, tile, joint) : previewCells(surface, tile, joint, surface.pattern === 'brick')),
    [surface, tile, joint, herringbone],
  );
  const swatch = (color: string, text: string) => (
    <span><i className={ui.swatch} style={{ background: color }} />{text}</span>
  );
  // SVG는 위가 0이므로 바닥 기준 y를 뒤집는다.
  const rect = (x: number, y: number, w: number, h: number) => ({ x, y: p.height - y - h, width: w, height: h });
  return (
    <div className={ui.preview}>
      <svg viewBox={`0 0 ${p.width} ${p.height}`} role="img" aria-label={`${PATTERN_LABEL[surface.pattern]} 배치 미리보기`}>
        <clipPath id={clip}><rect width={p.width} height={p.height} /></clipPath>
        <g clipPath={`url(#${clip})`}>
          <rect width={p.width} height={p.height} fill="#f7faf9" />
          {p.cells.map((c, i) => (
            <rect key={i} {...rect(c.x, c.y, c.w, c.h)} fill={c.cut ? 'var(--tile-cut)' : 'var(--tile)'}
              stroke="#fff" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
          ))}
          {surface.openings?.map((o, i) => (
            <rect key={i} {...rect(o.x ?? (surface.width - o.width) / 2, o.y ?? 0, o.width, o.height)}
              fill="#fff" stroke="var(--ink)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      </svg>
      <div className={ui.legend}>
        {!herringbone && swatch('var(--tile)', '온장')}
        {!herringbone && swatch('var(--tile-cut)', '잘린 타일')}
        {!!surface.openings?.length && <span>흰 칸: 개구부</span>}
        {herringbone && <span>패턴 예시이며 수량 계산의 근거가 아닙니다.</span>}
        {p.cropped && <span>타일이 많아 왼쪽 아래 일부만 표시합니다.</span>}
      </div>
    </div>
  );
});
