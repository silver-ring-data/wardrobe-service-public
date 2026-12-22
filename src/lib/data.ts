import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
import type { MisfitView } from '@/lib/misfit-options';
import seed from '@/data/seed-items.json';
import type { Item } from './wardrobe';
import { supabaseEnabled } from './supabase/admin';
import { ownedDb } from './supabase/owned';
import { getRole, isAuthed } from './auth-server';

export type DataMode = 'supabase' | 'local';

// Supabase가 없으면 src/data/seed-items.json + public/local-assets 이미지로 돈다.
const localSrc = (it: Item) => (it.image ? `/local-assets/${it.image}` : it.thumb_url || undefined);

import { imgUrl } from './img-url';
export { imgUrl };

/**
 * 찜해 둔 옷 (src/lib/holding.ts). 로컬 모드 개발 서버에서는 화면 확인용 예시를 돌려준다
 */
export async function getHeld(): Promise<Item[]> {
  if ((await getRole()) === 'guest') return [];
  if (!supabaseEnabled()) {
    if (process.env.NODE_ENV !== 'development') return [];
    const { demoHeld } = await import('@/data/demo-held');
    return demoHeld((seed as unknown as Item[]).map(it => ({ ...it, hidden: false, src: localSrc({ ...it, hidden: false }) })));
  }
  if (!(await isAuthed())) return [];
  const { listHeld } = await import('./holding');
  return listHeld();
}

/** 받아 보니 맞지 않았던 옷의 기록 (src/lib/misfits.ts, 이슈 #160). 로컬 모드 개발 서버에서는 화면 확인용 예시 */
export async function getMisfits(): Promise<MisfitView[]> {
  if ((await getRole()) === 'guest') return [];
  if (!supabaseEnabled()) {
    if (process.env.NODE_ENV !== 'development') return [];
    const { demoMisfits } = await import('@/data/demo-held');
    return demoMisfits((seed as unknown as Item[]).map(it => ({ ...it, hidden: false, src: localSrc({ ...it, hidden: false }) })));
  }
  if (!(await isAuthed())) return [];
  const { listMisfits } = await import('./misfits');
  return listMisfits();
}

export async function getItems(): Promise<{ items: Item[]; mode: DataMode }> {
  const role = await getRole();
  if (role === 'guest') return { items: (await import('./demo')).demo().items, mode: 'supabase' };
  if (!supabaseEnabled()) {
    const items = (seed as unknown as Item[]).map(it => ({ ...it, hidden: false, src: localSrc({ ...it, hidden: false }) }));
    return { items, mode: 'local' };
  }
  if (!role) return { items: [], mode: 'supabase' };
  const db = await ownedDb();
  const { data, error } = await db.from('clothes').select('*').order('id');
  if (error) throw new Error(archiveMessage('read', '옷장의 옷', error));
  const rows = data as Item[];
  return { items: rows.map(r => ({ ...r, src: (r.image && imgUrl(r.image)) || r.thumb_url || undefined })), mode: 'supabase' };
}
