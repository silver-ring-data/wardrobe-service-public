import 'server-only';
import seed from '@/data/seed-items.json';
import type { Item } from './wardrobe';
import { adminClient, supabaseEnabled } from './supabase/admin';
import { isAuthed } from './auth-server';

export type DataMode = 'supabase' | 'local';

// Supabase가 없으면 src/data/seed-items.json + public/local-assets 이미지로 돈다.
const localSrc = (it: Item) => (it.image ? `/local-assets/${it.image}` : it.thumb_url || undefined);

import { imgUrl } from './img-url';
export { imgUrl };

/**
 * Hold에 둔 고민 중인 옷 (src/lib/holding.ts). 로컬 모드 개발 서버에서는 화면 확인용 예시를 돌려준다
 */
export async function getHeld(): Promise<Item[]> {
  if (!supabaseEnabled()) {
    if (process.env.NODE_ENV !== 'development') return [];
    const { demoHeld } = await import('@/data/demo-held');
    return demoHeld((seed as unknown as Item[]).map(it => ({ ...it, hidden: false, src: localSrc({ ...it, hidden: false }) })));
  }
  if (!(await isAuthed())) return [];
  const { listHeld } = await import('./holding');
  return listHeld();
}

export async function getItems(): Promise<{ items: Item[]; mode: DataMode }> {
  if (!supabaseEnabled()) {
    const items = (seed as unknown as Item[]).map(it => ({ ...it, hidden: false, src: localSrc({ ...it, hidden: false }) }));
    return { items, mode: 'local' };
  }
  if (!(await isAuthed())) return { items: [], mode: 'supabase' };
  const db = adminClient();
  const { data, error } = await db.from('clothes').select('*').order('id');
  if (error) throw new Error('옷 목록을 못 불러왔어요: ' + error.message);
  const rows = data as Item[];
  return { items: rows.map(r => ({ ...r, src: (r.image && imgUrl(r.image)) || r.thumb_url || undefined })), mode: 'supabase' };
}
