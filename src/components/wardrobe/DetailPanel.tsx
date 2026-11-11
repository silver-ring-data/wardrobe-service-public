'use client';
import { useEffect, useRef, type FormEvent } from 'react';
import { CATS, MOODS, SEASONS, TPOS, cat, colorOf, inSeason } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import type { Api } from './types';

function Facts({ title, rows }: { title: string; rows: [string, string | undefined | null][] }) {
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  if (!shown.length) return null;
  return (
    <dl className="detail-facts"><span className="facts-title">{title}</span>
      {shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

/** 상품 상세: PC 오른쪽 패널 / 모바일 아래 시트. 열고 닫는 것만으로는 담긴 상태가 바뀌지 않는다 */
export function DetailPanel({ api, toast }: { api: Api; toast: (m: string) => void }) {
  const it = api.items.find(x => x.id === api.detail);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (it) close.current?.focus({ preventScroll: true }); }, [it?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && api.detail != null && !document.querySelector('dialog[open]')) { e.preventDefault(); api.closeDetail(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [api]);
  if (!it) return null;
  const a = it.attrs, sel = api.isSelected(it.id), editing = api.editing === it.id;

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), seasons = d.getAll('season').map(String);
    api.saveEdit(it.id, {
      name: String(d.get('name')).trim(), seg: String(d.get('seg')), option: String(d.get('option') || '').trim(),
      attrs: {
        ...a,
        color: String(d.get('color') || '').trim(), season: seasons.length === 4 ? '사계절' : seasons.join('·'),
        tpo: d.getAll('tpo').join(', '), mood: d.getAll('mood').slice(0, 2).join(', '),
        formality: String(d.get('formality') || ''), material: String(d.get('material') || '').trim(),
      },
    });
    close.current?.focus();
  };
  const chips = (name: string, values: string[], on: (v: string) => boolean) => values.map(v => (
    <label key={v} className="chip"><input type="checkbox" name={name} value={v} defaultChecked={on(v)}
      onChange={e => { if (name === 'mood' && e.target.checked && e.target.form!.querySelectorAll('input[name=mood]:checked').length > 2) { e.target.checked = false; toast('분위기는 최대 2개까지 고를 수 있어요.'); } }} /><span>{v}</span></label>
  ));

  return <>
    <div className="detail-scrim" id="detail-scrim" onClick={api.closeDetail} />
    <aside className="detail-panel" id="detail-panel" role="dialog" aria-modal="false" aria-labelledby="detail-title">
      <div className="detail-sheet">
        <button ref={close} type="button" className="detail-close" aria-label="상세 닫기" onClick={api.closeDetail}>×</button>
        <div id="detail-body">
          <figure className="detail-photo"><Photo it={it} /></figure>
          <span className="eyebrow">{cat(it.seg)?.[3]}{it.hidden && ' · 삭제됨'}</span>
          <h2 id="detail-title">{it.name}</h2>
          {editing ? (
            <form key={it.id} id="edit-form" className="edit-form" onSubmit={save}>
              <label className="field">상품명<input name="name" defaultValue={it.name} required maxLength={100} /></label>
              <label className="field">중분류<select name="seg" defaultValue={it.seg}>{CATS.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>
              <label className="field">구매 옵션<input name="option" defaultValue={it.option} maxLength={100} placeholder="예: 블랙 / FREE" /></label>
              <label className="field">색상<input name="color" defaultValue={colorOf(it)} maxLength={30} placeholder="예: 아이보리" /></label>
              <fieldset><legend>계절</legend>{chips('season', SEASONS, v => inSeason(a, v))}</fieldset>
              <fieldset><legend>용도</legend>{chips('tpo', TPOS, v => String(a.tpo || '').includes(v))}</fieldset>
              <fieldset><legend>분위기 · 최대 2개</legend>{chips('mood', MOODS, v => String(a.mood || '').includes(v))}</fieldset>
              <label className="field">포멀도<select name="formality" defaultValue={a.formality || ''}><option value="">없음</option>{[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}</select></label>
              <label className="field">소재<input name="material" defaultValue={a.material || ''} maxLength={60} /></label>
              <div className="edit-actions"><button type="submit" className="button primary">저장</button><button type="button" className="button" data-cancel-edit onClick={() => api.setEditing(null)}>취소</button></div>
            </form>
          ) : <>
            <Facts title="코디 정보" rows={[['색상', [colorOf(it), a.point && '포인트 ' + a.point].filter(Boolean).join(' · ')], ['계절', a.season], ['용도', a.tpo], ['분위기', a.mood], ['포멀도', a.formality && a.formality + ' / 5'], ['소재', a.material], ['기장', a.length], ['핏', a.fit]]} />
            <Facts title="구매 정보" rows={[['구매 옵션', it.option], ['마켓', it.shop], ['구매일', it.bought_at]]} />
            {it.source_url && <a className="detail-link" href={it.source_url} target="_blank" rel="noopener noreferrer">상품 링크 열기 <span aria-hidden="true">↗</span></a>}
            {!it.hidden && <>
              <button type="button" className={'button detail-add' + (sel ? '' : ' primary')} data-add={it.id} onClick={() => api.toggleSelection(it.id)}>{sel ? '코디에서 빼기' : '코디에 담기'}</button>
              {sel && <p className="detail-note">Styling room에 담겨 있어요.</p>}
            </>}
            {!api.readOnly && <div className="detail-manage">
              <button type="button" className="text-button" data-edit-item={it.id} onClick={() => api.setEditing(it.id)}>정보 수정</button>
              {it.hidden
                ? <button type="button" className="text-button" data-restore-item={it.id} onClick={() => api.restoreItems([it.id])}>복원</button>
                : <button type="button" className="text-button danger" data-delete-item={it.id} onClick={() => api.removeItems([it.id])}>목록에서 삭제</button>}
            </div>}
          </>}
        </div>
      </div>
    </aside>
  </>;
}
