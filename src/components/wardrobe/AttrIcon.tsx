'use client';
import { iconFor } from '@/lib/attr-icons';
import { COLOR_SWATCH } from '@/lib/attr-options';
import type { Item } from '@/lib/wardrobe';

/** 모양 속성 선 아이콘. 그릴 그림이 없으면 아무것도 그리지 않는다 */
export function AttrIcon({ k, v, it, size = 28 }: { k: string; v?: string; it?: Pick<Item, 'seg' | 'name' | 'attrs'>; size?: number }) {
  const icon = iconFor(k, v, it);
  if (!icon) return null;
  return (
    <svg className="attr-icon" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <path d={icon.d} /><path className="accent" d={icon.a} />
      {icon.dots?.map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r={icon.r ?? 1.3} />)}
    </svg>
  );
}

/** 색 견본 점 */
export function ColorDot({ color, size = 12 }: { color?: string; size?: number }) {
  const bg = color ? (COLOR_SWATCH as Record<string, string>)[color] : undefined;
  if (!bg) return null;
  return <span className="color-dot" style={{ background: bg, width: size, height: size }} aria-hidden="true" />;
}
