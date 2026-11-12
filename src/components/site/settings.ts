'use client';
import { loadSettings, saveSettings, type LoadedSettings, type Settings } from '@/app/settings-actions';

// 한 페이지에서 여러 컴포넌트가 불러도 서버엔 한 번만 묻는다
let pending: Promise<LoadedSettings | null> | null = null;
export const getSettings = () => (pending ??= loadSettings().catch(() => null));

export async function putSettings(patch: Settings) {
  const r = await saveSettings(patch).catch(() => ({ ok: false }));
  pending = null;
  return r.ok;
}
