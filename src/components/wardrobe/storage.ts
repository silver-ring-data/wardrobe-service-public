'use client';
import { inTour, tellTour } from '@/lib/tour';

// 브라우저 저장 (화면 설정 + Supabase 없을 때의 편집 기록). 키 이름은 시안과 같게 유지.
export const KEYS = {
  selection: 'maison-selection-v2',
  edits: 'maison-edits-v1',
  hidden: 'maison-hidden-v1',
  looks: 'maison-looks-v2',
  volumes: 'maison-volumes-v1',
  lookDays: 'maison-look-days-v1',
  userItems: 'maison-items-v2',
  profile: 'maison-profile-v2',
  theme: 'boutique-theme',
  notes: 'maison-notes-v1',
  desk: 'maison-desk-v1',
  seen: 'maison-seen-v1',
  listView: 'maison-list-view-v1',
  /** 컨시어지 착용컷의 지난 촬영 조건 (ShotOpt) */
  lastShot: 'maison-last-shot-v1',
  /** 입구의 매장 안내 권유에 답했는지 */
  tour: 'maison-tour-v1',
} as const;

const ACCOUNT_KEY = 'maison-account-v1';
/**
 * 로그인할 때 앞 사람이 이 브라우저에 남긴 값을 지운다. 남겨 두면 내 정보 화면에 앞 사람의 치수가 채워지고, 그대로 저장하면 새 계정에 적힌다.
 * 같은 사람이 다시 들어오면 열어 본 알림 같은 값은 그대로 둔다. 내 정보는 서버에서 다시 받으므로 늘 지운다
 */
export function claimBrowser(account: string) {
  try {
    const last = localStorage.getItem(ACCOUNT_KEY);
    localStorage.removeItem(KEYS.profile);
    if (last && last !== account) {
      Object.values(KEYS).forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
    }
    localStorage.setItem(ACCOUNT_KEY, account);
  } catch { /* 저장소를 못 쓰면 남은 값도 없다 */ }
}

/** 매장 안내(/tour)에서는 저장소 대신 이 탭의 메모리에 둔다: 실제 옷장에서 담은 옷 · 필터와 섞이지 않고, 새로 열면 비워진다 */
const tourBox = new Map<string, string>();
const tourStore = { getItem: (k: string) => tourBox.get(k) ?? null, setItem: (k: string, v: string) => void tourBox.set(k, v) };
const local = () => (inTour() ? tourStore : localStorage);
const session = () => (inTour() ? tourStore : sessionStorage);

export function readLS<T>(key: string, fallback: T): T {
  try {
    const v = local().getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLS(key: string, value: unknown) {
  try {
    local().setItem(key, JSON.stringify(value));
    if (key === KEYS.selection && Array.isArray(value)) tellTour({ picked: value as number[] });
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
    const v = session().getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeSS(key: string, value: unknown) {
  try { session().setItem(key, JSON.stringify(value)); } catch { /* 저장소를 못 쓰면 남기지 않는다 */ }
}
