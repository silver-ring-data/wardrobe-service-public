import 'server-only';
import seed from '@/data/seed-items.json';
import type { Item } from './wardrobe';
import { adminClient, supabaseEnabled } from './supabase/admin';
import { isAuthed } from './auth-server';

export type DataMode = 'supabase' | 'local';

// Supabase가 없으면 src/data/seed-items.json + public/local-assets 이미지로 돈다.
const localSrc = (it: Item) => (it.image ? `/local-assets/${it.image}` : it.thumb_url || undefined);

/** 상품컷 고정 주소 (src/app/img). 서명 URL과 달리 매번 같아서 브라우저가 캐시한다 */
export const imgUrl = (path: string) => '/img/' + path.split('/').map(encodeURIComponent).join('/');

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
