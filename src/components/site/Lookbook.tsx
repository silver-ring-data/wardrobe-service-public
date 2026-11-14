'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { deleteLook, type Look } from '@/app/actions';
import type { Item } from '@/lib/wardrobe';
import { Photo } from '@/components/wardrobe/ProductImage';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { useLookShot } from './LookShot';
import { Footer, SiteHeader } from './SiteHeader';

// 시안 시절 저장분은 item_ids 대신 items 배열을 가지고 있다
type StoredLook = Look & { items?: { id: number }[] };

export function Lookbook({ items, initialLooks, dataMode, readOnly = false }: { items: Item[]; initialLooks: Look[] | null; dataMode: 'supabase' | 'local'; readOnly?: boolean }) {
  const router = useRouter();
  const [looks, setLooks] = useState<StoredLook[]>(initialLooks ?? []);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    document.body.dataset.page = 'lookbook';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값 복원
    if (dataMode === 'local') setLooks(readLS<StoredLook[]>(KEYS.looks, []));
  }, [dataMode]);
  const shot = useLookShot(m => { setMsg(m); router.refresh(); });
  const byId = new Map(items.map(it => [it.id, it]));
  const idsOf = (l: StoredLook) => l.item_ids ?? l.items?.map(x => x.id) ?? [];

  const reuse = (l: StoredLook) => { writeLS(KEYS.selection, idsOf(l)); router.push('/wardrobe'); };
  const remove = async (l: StoredLook) => {
    const next = looks.filter(x => x.id !== l.id);
    if (dataMode === 'local') writeLS(KEYS.looks, next);
    else { const r = await deleteLook(l.id); if (!r.ok) return setMsg('삭제하지 못했어요: ' + (r.error || '')); }
    setLooks(next); setMsg('코디를 삭제했어요.');
  };

  return <>
    <SiteHeader active="lookbook" />
    <main className="lookbook">
      <div className="page-head">
        <div><span className="eyebrow">OUTFITS TO RETURN TO</span><h1>The lookbook</h1><p>저장한 코디 {looks.length}개</p></div>
        {looks.length > 0 && <Link className="button" href="/wardrobe">+ 새 코디 만들기</Link>}
      </div>
      {looks.length ? (
        <div className="lookbook-grid">
          {looks.map((look, i) => (
            <article className="look-card" key={look.id}>
              <span className="eyebrow">LOOK {String(looks.length - i).padStart(2, '0')}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {look.src && <img className="look-shot-image" src={look.src} alt={look.title + ' 착샷'} loading="lazy" />}
              <div className="look-collage">
                {idsOf(look).map(id => byId.get(id)).filter((x): x is Item => !!x).map(it => (
                  <figure key={it.id}><Photo it={it} /><figcaption>{it.name}</figcaption></figure>
                ))}
              </div>
              <h2>{look.title}</h2><p>{look.reason}</p>
              <div className="button-row">
                <button className="text-link" onClick={() => reuse(look)}>이 코디에서 다시 고르기</button>
                {!readOnly && dataMode === 'supabase' && <button className="text-link" onClick={() => shot.open({ look_id: look.id, title: look.title, item_ids: idsOf(look) })}>{look.src ? '착샷 다시 만들기' : '착샷 만들기'}</button>}
                {!readOnly && <button className="quiet" onClick={() => remove(look)}>삭제</button>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty"><p>마음에 드는 조합을 여기 모아두세요.</p><Link className="button primary" href="/wardrobe">첫 코디 만들기</Link></div>
      )}
      {dataMode === 'local' && <p className="prototype-note">이 브라우저에 저장한 코디예요.</p>}
      {shot.dialog}
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
