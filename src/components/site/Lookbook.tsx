'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { deleteLook, setShowcase, type Look } from '@/app/actions';
import type { Item } from '@/lib/wardrobe';
import { Photo } from '@/components/wardrobe/ProductImage';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { useLookShot } from './LookShot';
import { Footer } from './SiteHeader';

// 룩북 = 매장 안의 살롱: 남겨 둔 룩을 펼쳐 보고, 쇼윈도에 걸 룩을 고르고, Styling room에서 다시 입어 본다
// 시안 시절 저장분은 item_ids 대신 items 배열을 가지고 있다
type StoredLook = Look & { items?: { id: number }[] };

export function Lookbook({ items, initialLooks, initialShowcase = [], dataMode, readOnly = false }: { items: Item[]; initialLooks: Look[] | null; initialShowcase?: string[]; dataMode: 'supabase' | 'local'; readOnly?: boolean }) {
  const router = useRouter();
  const [looks, setLooks] = useState<StoredLook[]>(initialLooks ?? []);
  const [msg, setMsg] = useState('');
  const [showcase, setShowcaseIds] = useState<string[]>(initialShowcase);
  useEffect(() => {
    document.body.dataset.page = 'lookbook';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값 복원
    if (dataMode === 'local') setLooks(readLS<StoredLook[]>(KEYS.looks, []));
  }, [dataMode]);
  const shot = useLookShot(m => { setMsg(m); router.refresh(); });
  const byId = new Map(items.map(it => [it.id, it]));
  const idsOf = (l: StoredLook) => l.item_ids ?? l.items?.map(x => x.id) ?? [];

  const reuse = (l: StoredLook) => { writeLS(KEYS.selection, idsOf(l)); router.push('/wardrobe'); };
  const toggleWindow = async (l: StoredLook) => {
    const on = !showcase.includes(l.id);
    const r = await setShowcase(l.id, on);
    if (!r.ok) return setMsg('쇼윈도를 바꾸지 못했어요: ' + (('error' in r && r.error) || ''));
    setShowcaseIds(r.ids ?? []);
    setMsg(on ? `「${l.title}」을 입구 쇼윈도에 걸었어요.` : `「${l.title}」을 쇼윈도에서 내렸어요.`);
  };
  const remove = async (l: StoredLook) => {
    const next = looks.filter(x => x.id !== l.id);
    if (dataMode === 'local') writeLS(KEYS.looks, next);
    else { const r = await deleteLook(l.id); if (!r.ok) return setMsg('삭제하지 못했어요: ' + (r.error || '')); }
    setLooks(next); setMsg('코디를 삭제했어요.');
  };

  return <>
    <main className="lookbook">
      <div className="page-head">
        <div><span className="eyebrow">LOOKBOOK</span><h1>The Salon</h1><p>남겨 둔 룩 {looks.length}개 · 쇼윈도에 걸 룩을 골라 보세요</p></div>
        {looks.length > 0 && <Link className="button" href="/wardrobe">+ 새 코디 만들기</Link>}
      </div>
      {looks.length ? (
        <div className="lookbook-grid">
          {looks.map((look, i) => (
            <article className="look-card" key={look.id} data-window={showcase.includes(look.id)}>
              <span className="eyebrow">LOOK {String(looks.length - i).padStart(2, '0')}{showcase.includes(look.id) && <em className="window-badge">IN THE WINDOW</em>}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {look.src && <img className="look-shot-image" src={look.src} alt={look.title + ' 착샷'} loading="lazy" />}
              <div className="look-collage">
                {idsOf(look).map(id => byId.get(id)).filter((x): x is Item => !!x).map(it => (
                  <figure key={it.id}><Photo it={it} /><figcaption>{it.name}</figcaption></figure>
                ))}
              </div>
              <h2>{look.title}</h2><p>{look.reason}</p>
              <div className="button-row">
                <button className="text-link" onClick={() => reuse(look)}>Styling room에 담기</button>
                {/* 쇼윈도에는 착샷이 있는 룩만 건다 */}
                {!readOnly && dataMode === 'supabase' && look.src && <button className="text-link" onClick={() => toggleWindow(look)}>{showcase.includes(look.id) ? '쇼윈도에서 내리기' : '쇼윈도에 걸기'}</button>}
                {!readOnly && dataMode === 'supabase' && <button className="text-link" onClick={() => shot.open({ look_id: look.id, title: look.title, item_ids: idsOf(look) })}>{look.src ? '착샷 다시 만들기' : '착샷 만들기'}</button>}
                {!readOnly && <button className="quiet" onClick={() => remove(look)}>삭제</button>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty"><p>살롱에 남겨 둔 룩이 아직 없어요. Styling room이나 컨시어지 제안에서 「룩북에 저장」하면 여기에 모여요.</p><Link className="button" href="/wardrobe">첫 코디 만들기</Link></div>
      )}
      {dataMode === 'local' && <p className="prototype-note">이 브라우저에 저장한 코디예요.</p>}
      {shot.dialog}
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
