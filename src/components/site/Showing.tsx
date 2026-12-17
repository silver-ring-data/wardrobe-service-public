'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { setShown, type ShowKind } from '@/app/demo-actions';
import { askConfirm } from './ConfirmDialog';
import { Footer } from './SiteHeader';
import { NAV } from './PageFade';
import { setPreview } from './preview';

export type ShowCell = { id: number | string; name: string; src?: string; on: boolean };
export type ShowGroup = { key: string; label: string; cells: ShowCell[] };
export type ShowTalk = { id: number; title: string; when: string; text: string; count: number; on: boolean };

const TABS: [ShowKind, string][] = [['items', '옷'], ['looks', '룩북'], ['consults', '상담']];
const key = (kind: ShowKind, id: number | string) => `${kind}:${id}`;

/** 시연용 공개: 시연용 계정에 보일 옷 · 룩 · 상담을 눌러서 켜고 끈다. 누르면 바로 저장한다 */
export function Showing({ floors, looks, talks }: { floors: ShowGroup[]; looks: ShowCell[]; talks: ShowTalk[] }) {
  const [tab, setTab] = useState<ShowKind>('items');
  const [on, setOn] = useState(() => new Set([
    ...floors.flatMap(g => g.cells).filter(c => c.on).map(c => key('items', c.id)), ...looks.filter(c => c.on).map(c => key('looks', c.id)), ...talks.filter(t => t.on).map(t => key('consults', t.id)),
  ]));
  const [msg, setMsg] = useState('');
  useEffect(() => { document.body.dataset.page = 'settings'; }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3000); return () => clearTimeout(t); }, [msg]);

  const paint = (kind: ShowKind, ids: (number | string)[], value: boolean) => setOn(prev => {
    const next = new Set(prev);
    for (const id of ids) if (value) next.add(key(kind, id)); else next.delete(key(kind, id));
    return next;
  });
  const save = async (kind: ShowKind, ids: (number | string)[], value: boolean) => {
    // 이미 그 상태인 것은 빼서, 저장하지 못했을 때 바꾼 것만 되돌린다
    const change = ids.filter(id => on.has(key(kind, id)) !== value);
    if (!change.length) return;
    paint(kind, change, value);
    const r = await setShown(kind, change, value).catch(() => ({ ok: false, local: false, error: undefined }));
    if (r.ok) return setMsg(value ? '시연용에 공개했어요.' : '시연용에서 내렸어요.');
    if (r.local) return setMsg('로컬 모드라 저장하지 않고 화면에서만 바꿨어요.');
    paint(kind, change, !value);
    setMsg(r.error ?? '저장하지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
  };
  const hideAll = async (kind: ShowKind, label: string, ids: (number | string)[]) => {
    if (await askConfirm({ title: `${label}, 모두 비공개로 바꿀까요?`, body: '시연용에서만 보이지 않게 돼요. 내 옷장에는 그대로 있고, 언제든 다시 공개할 수 있어요.', confirm: '모두 비공개' })) await save(kind, ids, false);
  };
  const toggleTalk = async (t: ShowTalk) => {
    const now = on.has(key('consults', t.id));
    if (!now && !(await askConfirm({ title: `「${t.title}」 상담을 공개할까요?`, body: '주고받은 말과 결과 사진이 시연용에 그대로 보여요. 말 속에 적은 치수나 가격은 가려지지 않으니 먼저 확인해 주세요.', confirm: '공개하기' }))) return;
    await save('consults', [t.id], !now);
  };

  const count = (kind: ShowKind, ids: (number | string)[]) => ids.filter(id => on.has(key(kind, id))).length;
  const all: Record<ShowKind, (number | string)[]> = { items: floors.flatMap(g => g.cells.map(c => c.id)), looks: looks.map(c => c.id), consults: talks.map(t => t.id) };
  const group = (kind: ShowKind, g: ShowGroup) => {
    const ids = g.cells.map(c => c.id), n = count(kind, ids);
    return (
      <section key={g.key} className="showing-group" aria-label={g.label}>
        <div className="showing-head">
          <h2>{g.label}</h2><span>{g.cells.length}개 중 {n}개 공개</span>
          <button type="button" className="text-button" disabled={n === ids.length} onClick={() => void save(kind, ids, true)}>모두 공개</button>
          <button type="button" className="text-button" disabled={!n} onClick={() => void hideAll(kind, g.label, ids)}>모두 비공개</button>
        </div>
        <ul className="showing-grid" data-kind={kind}>
          {g.cells.map(c => (
            <li key={c.id}>
              <button type="button" className="showing-cell" aria-pressed={on.has(key(kind, c.id))} aria-label={`${c.name} 시연용에 공개`} title={c.name} onClick={() => void save(kind, [c.id], !on.has(key(kind, c.id)))}>
                <span className="showing-photo">{c.src ? <img src={c.src} alt="" loading="lazy" /> : <em>착용컷 없음</em>}</span>
                <span className="showing-name">{c.name}</span>
                <span className="showing-state">{on.has(key(kind, c.id)) ? '공개' : '비공개'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return <>
    <main className="profile-page showing-page">
      <div className="page-head">
        <div><span className="eyebrow">SETTINGS</span><h1>Guest view</h1><p>시연용 계정에 보여 줄 것을 골라요. 누르면 바로 바뀌어요. 구매처, 구매일, 메모, 치수는 공개해도 보내지 않아요.</p></div>
        <div className="showing-actions">
          <Link transitionTypes={NAV} className="button" href="/settings">설정으로</Link>
          <button type="button" className="button primary" onClick={() => setPreview(true)}>시연용으로 보기</button>
        </div>
      </div>
      <div className="showing-tabs" role="tablist" aria-label="공개할 것">
        {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label} <small>{count(k, all[k])} / {all[k].length}</small></button>)}
      </div>
      {tab === 'items' && floors.map(g => group('items', g))}
      {tab === 'looks' && (looks.length ? group('looks', { key: 'looks', label: '룩', cells: looks }) : <p className="showing-empty">아직 갤러리에 담은 룩이 없어요.</p>)}
      {tab === 'consults' && (talks.length ? (
        <ul className="showing-talks">
          {talks.map(t => (
            <li key={t.id}>
              <div><strong>{t.title}</strong><p>{t.text}</p><small>{[t.when, `말 ${t.count}개`].filter(Boolean).join(' · ')}</small></div>
              <button type="button" className="ai-switch" aria-pressed={on.has(key('consults', t.id))} aria-label={`${t.title} 시연용에 공개`} onClick={() => void toggleTalk(t)}>
                <span className="ai-switch-track" aria-hidden="true"><span /></span>{on.has(key('consults', t.id)) ? '공개' : '비공개'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="showing-empty">아직 나눈 상담이 없어요.</p>)}
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
