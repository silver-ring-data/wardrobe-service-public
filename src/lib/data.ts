import 'server-only';
import seed from '@/data/seed-items.json';
import type { Item } from './wardrobe';
import { adminClient, BUCKET, supabaseEnabled } from './supabase/admin';
import { isAuthed } from './auth-server';

export type DataMode = 'supabase' | 'local';

// Supabase가 없으면 src/data/seed-items.json + public/local-assets 이미지로 돈다.
const localSrc = (it: Item) => (it.image ? `/local-assets/${it.image}` : it.thumb_url || undefined);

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
  const paths = rows.map(r => r.image).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await db.storage.from(BUCKET).createSignedUrls(paths, 60 * 60 * 24);
    signed?.forEach(s => s.path && s.signedUrl && urls.set(s.path, s.signedUrl));
  }
  return { items: rows.map(r => ({ ...r, src: (r.image && urls.get(r.image)) || r.thumb_url || undefined })), mode: 'supabase' };
}
