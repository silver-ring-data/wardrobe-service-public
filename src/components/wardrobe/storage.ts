'use client';
// 브라우저 저장 (화면 설정 + Supabase 없을 때의 편집 기록). 키 이름은 시안과 같게 유지.
export const KEYS = {
  selection: 'maison-selection-v2',
  mode: 'maison-mode-v1',
  edits: 'maison-edits-v1',
  hidden: 'maison-hidden-v1',
  looks: 'maison-looks-v2',
  volumes: 'maison-volumes-v1',
  userItems: 'maison-items-v2',
  profile: 'maison-profile-v2',
  theme: 'boutique-theme',
  notes: 'maison-notes-v1',
  desk: 'maison-desk-v1',
  seen: 'maison-seen-v1',
  listView: 'maison-list-view-v1',
} as const;

export function readLS<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLS(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * 탭 동안만 남기는 값 (sessionStorage). 같은 탭에서 화면을 옮기거나 새로고침해도 남고, 탭을 닫으면 지워진다.
 * 필터처럼 다음 날까지 남으면 「왜 옷이 적지?」가 되는 값에 쓴다
 */
export const SESSION_KEYS = {
  filters: 'maison-filters-v1',
} as const;

export function readSS<T>(key: string, fallback: T): T {
  try {
    const v = sessionStorage.getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeSS(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장소를 못 쓰면 남기지 않는다 */ }
}
