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
