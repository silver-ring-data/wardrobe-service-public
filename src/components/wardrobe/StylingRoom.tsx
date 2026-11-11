'use client';
import { useRef, useState } from 'react';
import { MAX_LOOK, MOODS, cat, role, type Item, type Role } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import type { Api } from './types';

type Result = { items: Item[]; added: number[]; reason: string };

/** 조합 제안: 비어 있는 역할(상하의·슈즈·백·액세서리)을 무드 태그 우선으로 채운다. AI 연결 전 시안 */
function propose(api: Api, avoid: string[]): Result {
  const chosen = api.selection.map(id => api.items.find(x => x.id === id)).filter((x): x is Item => !!x);
  const roles = new Set(chosen.map(role)), needs: Role[] = [];
  if (!roles.has('dress')) { if (!roles.has('top')) needs.push('top'); if (!roles.has('bottom')) needs.push('bottom'); }
  for (const r of ['shoes', 'bag', 'acc'] as Role[]) if (!roles.has(r)) needs.push(r);
  const terms: Record<string, string[]> = { '크롭 기장': ['크롭'], '미니 기장': ['미니'], '오버핏': ['오버핏'], '와이드 팬츠': ['와이드'], '오프숄더': ['오프숄더'] };
  const pool = api.visible.filter(x => x.prepared && !chosen.includes(x) && !avoid.some(a => (terms[a] || [a]).some(t => x.name.includes(t))));
  const added: Item[] = [];
  for (const r of needs) {
    const cands = pool.filter(x => role(x) === r && !added.includes(x));
    const pick = cands.find(x => String(x.attrs.mood || '').includes(api.mood)) || cands[0];
    if (pick && chosen.length + added.length < MAX_LOOK) added.push(pick);
  }
  return {
    items: [...chosen, ...added], added: added.map(x => x.id),
    reason: added.length ? `${api.mood} 무드를 먼저 참고하고, 비어 있던 ${added.map(x => cat(x.seg)?.[1]).join(' · ')}를 보유한 상품컷에서 골랐어요. 태그를 이용한 시안용 조합이며 AI 분석은 아직 연결되지 않았어요.` : '추가할 상품을 찾지 못해 고른 아이템만 모았어요.',
  };
}

export function StylingRoom({ api, setMood, onSave, avoid, inert }: {
  api: Api; setMood: (m: string) => void; onSave: (title: string, r: Result) => Promise<void>; avoid: string[]; inert: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [title, setTitle] = useState('');
  const chosen = api.selection.map(id => api.items.find(x => x.id === id)).filter((x): x is Item => !!x);

  const show = (mode: 'manual' | 'recommend') => {
    if ((mode === 'manual' && chosen.length < 2) || !chosen.length) return;
    setResult(mode === 'manual' ? { items: chosen, added: [], reason: '직접 고른 아이템으로 구성한 코디예요.' } : propose(api, avoid));
    setTitle(api.mood + ' 코디');
    dialog.current?.showModal();
  };
  const replace = (old: Item) => {
    if (!result) return;
    const next = api.visible.find(x => x.prepared && role(x) === role(old) && !result.items.some(y => y.id === x.id));
    if (!next) return;
    setResult({ items: result.items.map(x => (x === old ? next : x)), added: result.added.filter(id => id !== old.id), reason: '일부 아이템을 바꾼 코디예요. 다른 아이템은 그대로 유지했어요.' });
  };

  return <>
    <section className="styling-panel styling-bar" id="styling-panel" aria-label="코디 구성" inert={inert} aria-hidden={inert}>
      <div className="styling-heading"><span className="eyebrow">YOUR SELECTION</span><h2>Styling room</h2><p>상세에서 ‘코디에 담기’를 누르면 여기에 담겨요.</p></div>
      <section className="selected-section">
        <div className="selected-heading"><span>함께 입을 아이템</span><span id="selection-count" className="muted">{chosen.length} / {MAX_LOOK}</span></div>
        <ul className="selected-list" id="selected-list">
          {chosen.map(it => (
            <li key={it.id} title={it.name}>
              <button type="button" className="selected-open" data-detail={it.id} aria-haspopup="dialog" aria-label={`${it.name} 상세 보기`} onClick={e => api.openDetail(it.id, e.currentTarget)}><Photo it={it} /></button>
              <button type="button" className="selected-remove" aria-label={`${it.name} 코디에서 빼기`} onClick={() => api.toggleSelection(it.id)}>×</button>
            </li>
          ))}
        </ul>
        {!chosen.length && <p className="selected-hint" id="selection-hint">층을 옮겨도 고른 옷은 그대로 남아요.</p>}
      </section>
      <div className="styling-actions">
        <span className="eyebrow">MOOD</span>
        <div className="moods" id="moods">{MOODS.slice(0, 6).map(m => <button key={m} className="mood" aria-pressed={api.mood === m} onClick={() => setMood(m)}>{m}</button>)}</div>
        <div className="button-row">
          <button className="button primary" id="make-look" disabled={chosen.length < 2} onClick={() => show('manual')}>코디 만들기</button>
          <button className="button" id="recommend" disabled={!chosen.length} onClick={() => show('recommend')}>조합 제안</button>
        </div>
        <p className="prototype-note">보유 아이템과 태그로 조합하는 시안 기능이에요.</p>
      </div>
    </section>
    <dialog ref={dialog} id="look-dialog" aria-labelledby="look-dialog-title">
      <div className="dialog-top"><div><span className="eyebrow">THE OUTFIT</span><h2 id="look-dialog-title">Your next look</h2></div>
        <button className="close" aria-label="닫기" onClick={() => dialog.current?.close()}>×</button></div>
      <label className="field">코디 이름<input value={title} maxLength={60} onChange={e => setTitle(e.target.value)} /></label>
      <div className="look-collage">{result?.items.map(it => (
        <figure key={it.id}><Photo it={it} /><figcaption>{result.added.includes(it.id) ? '제안 · ' : ''}{it.name}<br />
          <button className="quiet" onClick={() => replace(it)}>이 아이템 바꾸기</button></figcaption></figure>
      ))}</div>
      <p className="look-reason">{result?.reason}</p>
      <div className="button-row">
        {!api.readOnly && <button className="button primary" onClick={async () => { if (result) { await onSave(title.trim() || '나의 코디', result); dialog.current?.close(); } }}>룩북에 저장</button>}
        <button className="button" onClick={() => dialog.current?.close()}>계속 고르기</button>
      </div>
    </dialog>
  </>;
}
