// 코디 추천의 팔레트: 주인이 고르는 색 조합. 화면 · 서버 · 작업자(scripts/auto-register)가 같은 목록을 쓴다.
// 작업자가 바로 불러 쓰므로 '@/' 경로를 쓰지 않는다. key는 의뢰(input.palette)에 저장되므로 바꾸지 않는다.
import type { COLORS } from './attr-options';

type Color = (typeof COLORS)[number];
export type Palette = { key: string; colors: readonly Color[] };
/** 옷장의 상의 · 하의 · 겉옷 · 원피스에 많은 색으로 묶었다 (2026-12-25) */
export const PALETTES: readonly Palette[] = [
  { key: 'mono', colors: ['블랙', '아이보리'] },
  { key: 'rose', colors: ['핑크', '아이보리'] },
  { key: 'ash', colors: ['그레이', '차콜', '핑크'] },
  { key: 'marine', colors: ['네이비', '스카이블루', '화이트'] },
  { key: 'earth', colors: ['브라운', '베이지', '아이보리'] },
  { key: 'wine', colors: ['버건디', '블랙'] },
];
export const paletteOf = (key: unknown): Palette | undefined => PALETTES.find(p => p.key === key);
export const paletteLabel = (key: unknown): string => paletteOf(key)?.colors.join(' · ') ?? '';
/** 전표에 적힌 이름으로 되찾는다 (같은 조건으로 다시 맡길 때) */
export const paletteByLabel = (label?: string): string | undefined => PALETTES.find(p => p.colors.join(' · ') === label)?.key;
/** 꼭 넣을 옷의 색이 많이 든 조합부터 (같으면 원래 순서) */
export const palettesFor = (colors: string[]): Palette[] => {
  const hit = (p: Palette) => p.colors.filter(c => colors.includes(c)).length;
  return [...PALETTES].sort((a, b) => hit(b) - hit(a));
};
