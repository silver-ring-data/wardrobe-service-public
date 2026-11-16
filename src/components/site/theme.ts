'use client';
// 내 정보에서 고르는 화면 테마 (시안 boutique.js applyTheme 이식)
const VARIANTS: Record<string, Record<string, string>> = {
  gallery: { paper: '#f9f8f5', surface: '#efeee9', wall: '#eeece6', ink: '#292722', muted: '#777167', line: '#d8d4cb', wood: '#6b655a', 'wood-light': '#938779', metal: '#91877a', soft: '#e8e5de', white: '#ffffff', accent: '#6b655a' },
  noir: { paper: '#25211e', surface: '#312b25', wall: '#3e352d', ink: '#e9e3d8', muted: '#b3a695', line: '#51463b', wood: '#80705d', 'wood-light': '#a18b71', metal: '#b4a186', soft: '#443a30', white: '#2d2722', accent: '#a18b71' },
};
// 화면 색은 이 변수만 쓴다. CSS에 색을 직접 적으면 테마가 바뀌어도 따라오지 않는다 (AGENTS.md 「테마」)
const VARS = ['paper', 'surface', 'wall', 'ink', 'muted', 'line', 'wood', 'wood-light', 'metal', 'soft', 'white', 'accent'];
export const THEMES: [string, string, string][] = [['natural', '아이보리 · 월넛', ''], ['gallery', '화이트 갤러리', 'gallery'], ['noir', '누아르 월넛', 'noir']];

/** 스타일링 룸의 손글씨 이름 메모 표시 여부. CSS가 html[data-notes]로 켜고 끈다. */
export function applyNotes(on: boolean) {
  document.documentElement.dataset.notes = on ? 'on' : 'off';
}

/** 컨시어지의 접수·준비 표시: 한 줄 요약(brief) 또는 사진 있는 행택(full). CSS가 html[data-desk]로 바꾼다. */
export function applyDesk(mode: string | null | undefined) {
  document.documentElement.dataset.desk = mode === 'full' ? 'full' : 'brief';
}

export function applyTheme(t: string) {
  const root = document.documentElement;
  root.dataset.theme = t;
  const s = root.style;
  for (const k of VARS) s.removeProperty('--' + k);
  for (const [k, v] of Object.entries(VARIANTS[t] || {})) s.setProperty('--' + k, v);
}
