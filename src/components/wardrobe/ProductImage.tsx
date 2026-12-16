'use client';
import { useId } from 'react';
import type { Item } from '@/lib/wardrobe';

/**
 * 코디 배치용 사진: 옷(상의·하의·원피스·아우터)은 옷장 진열과 같은 기준(여백을 자르고 한 벌 폭에 맞춤)으로 그려
 * 상하의 크기 비율이 옷장과 같게 보인다. 나머지는 원래 사진.
 */
export function FitPhoto({ it, trim }: { it: Item; trim?: 'top' | 'bottom' }) {
  const garment = ['outer', 'dress', 'top', 'bottom'].includes(it.seg);
  // trim: 상품컷의 투명 여백을 잘라 상품만 칸에 채운다. 상품컷마다 여백이 달라(긴 변 80% 이하) 스타킹처럼
  // 칸 높이에 맞춰야 하는 물건이 사진마다 짧거나 길게 보이는 것을 막는다. 'top'은 칸 위에, 'bottom'은 칸 아래(신발)에 붙인다
  if (trim && it.bounds && it.src) {
    const b = it.bounds, W = 1000, H = W / b.aspect;
    return (
      <svg className="item-img trimmed-cutout" viewBox={`${b.x * W} ${b.y * H} ${b.w * W} ${b.h * H}`} preserveAspectRatio={trim === 'bottom' ? 'xMidYMax meet' : 'xMidYMin meet'} role="img" aria-label={it.name}>
        <image href={it.src} width={W} height={H} />
      </svg>
    );
  }
  return garment && it.bounds && it.src ? <NormalizedImage it={it} garments selected={false} plain /> : <Photo it={it} />;
}

/** 일반 사진 (상세·목록·Styling room) */
export function Photo({ it, className }: { it: Item; className?: string }) {
  if (!it.src) return <span className={'photo-missing ' + (className || '')}>사진 준비 중</span>;
  return <img src={it.src} alt={it.name} className={className} loading="lazy" referrerPolicy="no-referrer" />;
}

/**
 * 진열용 상품컷: 투명 여백을 잘라 같은 캔버스 크기로 맞추고, 그림자와 (담긴 상품만) 실루엣 외곽선을 그린다.
 * 원피스는 허리 너비를 58 단위로 맞춰 옷끼리 크기를 비슷하게 보정한다.
 */
/** ground: 선반에 놓인 물건(3층 신발·가방)만 바닥 접지 그림자를 그린다. 4·5층 소품·주얼리는 벽 그림자만 */
export function NormalizedImage({ it, garments, selected, ground = false, plain = false }: { it: Item; garments: boolean; selected: boolean; ground?: boolean; plain?: boolean }) {
  // 주얼리 줄처럼 가는 실루엣은 흐리면 그림자가 사라지므로, 조금 부풀린 뒤 넓게 흐린다
  const thin = it.seg === 'jewel';
  const fid = 'sil-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const b = it.bounds;
  if (!b || !it.src) return <Photo it={it} className="item-img" />;
  const W = 1000, H = W / b.aspect;
  const box = { x: b.x * W, y: b.y * H, w: b.w * W, h: b.h * H };
  const f = it.fit && { waistX: it.fit.waistX * W, waistWidth: it.fit.waistWidth * W };
  const bottom = it.seg === 'bottom', tops = it.seg === 'top';
  // 3층 신발은 옆으로 길어 캔버스를 낮게, 가방은 끈까지 세로로 길어 캔버스를 높게 잡아 칸을 꽉 채운다
  const bag = it.seg === 'bigbag';
  const cw = 180, chBase = garments ? (tops ? 175 : bottom ? 190 : 300) : ground ? (bag ? 178 : 145) : 170;
  // plain: 옷걸이·그림자 없이 옷만 (Styling room·코디 배치). 옷걸이 자리(위 22)를 빼고 같은 크기 기준으로 그린다
  const ch = plain && garments ? chBase - 22 : chBase;
  const maxW = garments ? (bottom ? 150 : tops ? 150 : 145) : ground ? 168 : 148, maxH = chBase - (garments ? 27 : ground ? 6 : 12);
  // 허리 정보가 있는 옷(원피스 등)은 허리 폭으로 크기를 맞춘다. 원피스는 상의보다 작아 보여 더 크게 잡고, 칸 높이는 넘지 않게 한다
  const waist = it.seg === 'dress' ? 72 : 58;
  const scale = f ? Math.min(waist / f.waistWidth, maxH / box.h) : Math.min(maxW / box.w, maxH / box.h);
  const width = box.w * scale, height = box.h * scale;
  const x = f ? 90 - (f.waistX + f.waistWidth / 2 - box.x) * scale : (cw - width) / 2;
  const y = garments ? (plain ? 0 : 22) : ch - height - 5;
  // The rear tip is hidden by the rod. The garment covers the lower stem.
  const hanger = 'M90 1.5C93-1 96 1 96 4c0 4-6 6-6 11v19';
  return (
    <svg className={'item-img normalized-cutout ' + (garments ? 'garment-cutout' : 'object-cutout')} viewBox={`0 0 ${cw} ${ch}`}
      preserveAspectRatio={garments ? 'xMidYMin meet' : 'xMidYMax meet'} role="img" aria-label={it.name} data-normalized={it.seg}>
      <defs>
        {garments && !plain && <linearGradient id={fid + '-silver'} x1="86" y1="0" x2="96" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#69727a" />
          <stop offset=".34" stopColor="#f7fbff" />
          <stop offset=".58" stopColor="#a1aab3" />
          <stop offset=".8" stopColor="#edf3f8" />
          <stop offset="1" stopColor="#69727a" />
        </linearGradient>}
        <filter id={fid} x="-40%" y="-30%" width="180%" height="170%" colorInterpolationFilters="sRGB">
          <feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="discrete" tableValues="0 1" /></feComponentTransfer>
          {/* 실사처럼 뭉뚱그린 그림자: 실루엣을 크게 흐려 뒤 벽에 비친 것처럼 둔다 (옷은 아래로, 물건은 살짝 위·옆으로) */}
          {/* 주얼리는 연하고 흐릿하게: 또렷하면 그림자가 또 하나의 목걸이처럼 보인다 */}
          {thin && <feMorphology in="solid" operator="dilate" radius="1" result="solid" />}
          <feGaussianBlur in="solid" stdDeviation={garments ? 6 : thin ? 5 : 7} result="blur" />
          <feOffset in="blur" dx={garments ? 12 : thin ? 5 : 11} dy={garments ? 14 : thin ? -2 : -6} result="offset" />
          <feFlood floodColor="#100904" floodOpacity={garments ? '.7' : thin ? '.32' : '.78'} />
          <feComposite in2="offset" operator="in" result="shadow" />
          {selected && <>
            <feMorphology in="solid" operator="dilate" radius="1.7" result="expanded" />
            <feComposite in="expanded" in2="solid" operator="out" result="edge" />
            <feFlood floodColor="#fff4cf" />
            <feComposite in2="edge" operator="in" result="outline" />
          </>}
          <feMerge>
            <feMergeNode in="shadow" />
            {selected && <feMergeNode in="outline" />}
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {ground && <radialGradient id={fid + '-ground'}>
          <stop offset="0" stopColor="#1d120a" stopOpacity=".65" />
          <stop offset=".6" stopColor="#1d120a" stopOpacity=".25" />
          <stop offset="1" stopColor="#1d120a" stopOpacity="0" />
        </radialGradient>}
      </defs>
      {/* 바닥(선반)에 닿는 접지 그림자 */}
      {ground && <ellipse cx={x + width / 2} cy={y + height - 1} rx={width * 0.55} ry={Math.max(3, height * 0.07)} fill={`url(#${fid}-ground)`} />}
      {garments && !plain && <path className="integrated-hanger" d={hanger} fill="none" stroke={`url(#${fid}-silver)`} strokeWidth="2" strokeLinecap="round" />}
      <g className="product-silhouette" data-outlined={selected} filter={plain ? undefined : `url(#${fid})`}>
        <svg x={x} y={y} width={width} height={height} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMin meet">
          <image href={it.src} width={W} height={H} />
        </svg>
      </g>
    </svg>
  );
}
