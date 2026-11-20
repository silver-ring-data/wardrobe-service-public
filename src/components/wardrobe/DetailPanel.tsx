'use client';
import { CategoryFields } from './CategoryFields';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ITEM_FLOORS, MOODS, SEASONS, TPOS, cat, categoryGroup, colorOf, inSeason, itemSubtype } from '@/lib/wardrobe';
import { stylingAttrs, stylingFields } from '@/lib/styling-fields';
import { ATTR_OPTIONS, isMulti, optionValues, splitValues, type OptionKey } from '@/lib/attr-options';
import { ColorPalette } from './ColorPalette';
import { IconPicker } from './IconPicker';
import { AttrIcon, ColorDot } from './AttrIcon';
import { ICON_KEYS } from '@/lib/attr-icons';
import type { ReactNode } from 'react';
import { Photo } from './ProductImage';
import { RepairDialog } from './RepairDialog';
import type { Api } from './types';


const isOptionKey = (key: string): key is OptionKey => key in ATTR_OPTIONS;

/** 선택지 하나 고르기. 목록에 없는 기존 값은 지우지 않도록 그대로 보여 준다 */
function OptionSelect({ name, current, values }: { name: OptionKey; current?: string; values: readonly string[] }) {
  const value = current?.trim() || '';
  return (
    <label className="coord-row">{ATTR_OPTIONS[name].label}
      <select name={name} defaultValue={value}>
        <option value="">-</option>
        {value && !values.includes(value) && <option value={value}>{value} (목록에 없음)</option>}
        {values.map(v => <option key={v} value={v}>{v}</option>)}
      </select>
    </label>
  );
}

/** 표시 값: 글자, 또는 [그림, 글자] */
type FactValue = string | undefined | null | [ReactNode, string | undefined];
const factText = (v: FactValue) => (Array.isArray(v) ? v[1] : v)?.trim() || '';

function Facts({ title, rows, columns = false }: { title: string; columns?: boolean; rows: [string, FactValue][] }) {
  const shown = rows.filter(([, value]) => factText(value));
  if (!shown.length) return null;
  return (
    <section className="detail-facts" data-columns={columns}><h3 className="facts-title">{title}</h3><dl>
      {shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{Array.isArray(v) && factText(v) ? <span className="fact-with-icon">{v[0]}{v[1]}</span> : factText(v) || "-"}</dd></div>)}
    </dl></section>
  );
}

/** 상품 상세: PC 오른쪽 패널 / 모바일 아래 시트. 열고 닫는 것만으로는 담긴 상태가 바뀌지 않는다 */
/** docked: PC에서 Styling room 아래 칸에 핵심 정보만 넣는다. 전체 정보·수정은 넓은 창으로 띄운다 */
export function DetailPanel({ api, toast, docked = false }: { api: Api; toast: (m: string) => void; docked?: boolean }) {
  const it = api.items.find(x => x.id === api.detail);
  const close = useRef<HTMLButtonElement>(null);
  const [collapsedItem, setCollapsedItem] = useState<number | null>(null);
  // 옷 수선 맡기기 창을 연 옷 (진열 중인 옷만, Supabase 모드에서 주인만)
  const [repairing, setRepairing] = useState<number | null>(null);
  const collapsed = it != null && collapsedItem === it.id;
  useEffect(() => {
    if (!it) return;
    close.current?.focus({ preventScroll: true });
    // 도킹 상태에서는 새 옷을 고를 때 탭 내용을 맨 위부터 보여 준다
    if (docked) close.current?.closest('.room-tabpanel')?.scrollTo({ top: 0 });
  }, [it?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && api.detail != null && !document.querySelector('dialog[open]')) { e.preventDefault(); api.closeDetail(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [api]);
  if (!it) return docked ? <p className="detail-empty">왼쪽 진열장에서 옷을 누르면 여기에 정보가 보여요.</p> : null;
  const a = stylingAttrs(it), sel = api.isSelected(it.id), editing = api.editing === it.id;

  const fields = stylingFields(it);

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), seasons = d.getAll('season').map(String);
    api.saveEdit(it.id, {
      name: String(d.get('name')).trim(), seg: String(d.get('seg')), option: String(d.get('option') || '').trim(),
      shop: String(d.get('shop') || '').trim(), bought_at: String(d.get('bought_at') || '') || null,
      attrs: {
        ...a,
        ...Object.fromEntries(fields.map(([key]) => [key, isOptionKey(key) && isMulti(key) ? d.getAll(key).join(', ') : String(d.get(key) || '').trim()])),
        subtype: String(d.get('subtype') || ''),
        color: String(d.get('color') || '').trim(), point: String(d.get('point') || ''), pattern: String(d.get('pattern') || ''),
        season: seasons.length === 4 ? '사계절' : seasons.join('·'),
        tpo: d.getAll('tpo').join(', '), mood: d.getAll('mood').slice(0, 2).join(', '),
        formality: '', material: String(d.get('material') || '').trim(),
        purchase_size: String(d.get('purchase_size') || '').trim(), notes: String(d.get('notes') || '').trim(),
      },
    });
    close.current?.focus();
  };
  const chips = (name: string, values: string[], on: (v: string) => boolean) => values.map(v => (
    <label key={v} className="chip"><input type="checkbox" name={name} value={v} defaultChecked={on(v)}
      onChange={e => { if (name === 'mood' && e.target.checked && e.target.form!.querySelectorAll('input[name=mood]:checked').length > 2) { e.target.checked = false; toast('분위기는 최대 2개까지 고를 수 있어요.'); } }} /><span>{v}</span></label>
  ));

  const head = <>
          <figure className="detail-photo"><Photo it={it} /></figure>
          <span className="eyebrow">{[ITEM_FLOORS.find(([floor]) => floor === cat(it.seg)?.[2])?.[1], categoryGroup(it.seg).label, itemSubtype(it) || "미분류"].filter(Boolean).join(' / ')}{it.hidden && ' · 삭제됨'}</span>
          <h2 id="detail-title">{it.name}</h2>
  </>;
  const form = (
            <form key={it.id} id="edit-form" className="edit-form edit-3col" onSubmit={save}>
              {/* 1열: 기본 · 구매 정보 */}
              <div className="edit-col">
                <label className="field">상품명<input name="name" defaultValue={it.name} required maxLength={100} /></label>
                <div className="detail-edit-grid detail-edit-categories"><CategoryFields initialSeg={it.seg} initialSubtype={itemSubtype(it)} /></div>
                <div className="edit-purchase">
                  <label className="field">구매 옵션<input name="option" defaultValue={it.option} maxLength={100} /></label>
                  <label className="field">구매 사이즈<input name="purchase_size" defaultValue={a.purchase_size || ''} maxLength={60} /></label>
                  <label className="field">마켓<input name="shop" defaultValue={it.shop} maxLength={100} /></label>
                  <label className="field">구매일<input type="date" name="bought_at" defaultValue={it.bought_at?.slice(0, 10)} /></label>
                </div>
                <label className="field">비고<textarea name="notes" defaultValue={a.notes || ''} maxLength={500} rows={2} /></label>
                <div className="edit-actions"><button type="submit" className="button primary">저장</button><button type="button" className="button" data-cancel-edit onClick={() => api.setEditing(null)}>취소</button></div>
              </div>
              {/* 2열: 색 · 소재 · 스타일 */}
              <div className="edit-col coord-edit">
                <h3 className="facts-title">색 · 소재 · 스타일</h3>
                <ColorPalette name="color" label="색상" current={colorOf(it)} />
                <ColorPalette name="point" label="포인트" current={a.point} />
                <div className="coord-grid">
                  <OptionSelect name="material" current={a.material} values={optionValues('material', it)} />
                  {fields.filter(([key]) => !(isOptionKey(key) && (isMulti(key) || ICON_KEYS.includes(key)))).map(([key, label]) => isOptionKey(key)
                    ? <OptionSelect key={key} name={key} current={a[key]} values={optionValues(key, it)} />
                    : <label className="coord-row" key={key}>{label}<input name={key} defaultValue={a[key] || ''} maxLength={60} /></label>)}
                </div>
                <div className="coord-chips">
                  <fieldset><legend>계절</legend><div>{chips('season', SEASONS, v => inSeason(a, v))}</div></fieldset>
                  <fieldset><legend>용도</legend><div>{chips('tpo', TPOS, v => String(a.tpo || '').includes(v))}</div></fieldset>
                  <fieldset><legend>분위기 <small>최대 2개</small></legend><div>{chips('mood', MOODS, v => String(a.mood || '').includes(v))}</div></fieldset>
                  {fields.filter(([key]) => isOptionKey(key) && isMulti(key)).map(([key, label]) => (
                    <fieldset key={key}><legend>{label}</legend><div>{chips(key, [...optionValues(key as OptionKey, it)], v => splitValues(key as OptionKey, a[key]).includes(v))}</div></fieldset>
                  ))}
                </div>
              </div>
              {/* 3열: 모양 (그림 버튼) */}
              <div className="edit-col coord-edit">
                <h3 className="facts-title">모양</h3>
                <IconPicker name="pattern" it={it} current={a.pattern} values={optionValues('pattern', it)} />
                {fields.filter(([key]) => isOptionKey(key) && ICON_KEYS.includes(key)).map(([key]) => (
                  <IconPicker key={key} name={key as OptionKey} it={it} current={a[key]} values={optionValues(key as OptionKey, it)} />
                ))}
              </div>
            </form>
  );
  const facts = <>
            <Facts title="스타일" columns rows={[['계절', a.season], ['용도', a.tpo], ['분위기', a.mood], ['디테일', a.detail]]} />
            <Facts title="색 · 소재" columns rows={[['색상', [<span key="c" className="dots"><ColorDot color={colorOf(it)} /></span>, colorOf(it)]], ['포인트', [<ColorDot key="p" color={a.point} />, a.point]], ['소재', a.material], ['무늬', [<AttrIcon key="pt" k="pattern" v={a.pattern} size={24} />, a.pattern]], ['비침', a.sheerness]]} />
            <Facts title="모양" columns rows={fields.filter(([key]) => !['detail', 'sheerness'].includes(key)).map(([key, label]): [string, FactValue] => [label, ICON_KEYS.includes(key as OptionKey) ? [<AttrIcon key={key} k={key} v={a[key]} it={it} size={26} />, a[key]] : a[key]])} />
            <Facts title="비고" rows={[[ "메모", a.notes ]]} />
            {it.source_url && <a className="detail-link" href={it.source_url} target="_blank" rel="noopener noreferrer">상품 링크 열기 <span aria-hidden="true">↗</span></a>}
  </>;
  const canRepair = !api.readOnly && api.dataMode === 'supabase' && it.prepared && !it.hidden && !!it.image;
  const repairButton = canRepair && <button type="button" className="text-button" onClick={() => setRepairing(it.id)}>수선 맡기기</button>;
  const repairDialog = repairing === it.id && <RepairDialog it={it} toast={toast} onClose={() => setRepairing(null)} />;
  const manage = !api.readOnly && <div className="detail-manage">
              <button type="button" className="text-button" data-edit-item={it.id} onClick={() => api.setEditing(it.id)}>정보 수정</button>
              {repairButton}
              {it.hidden
                ? <button type="button" className="text-button" data-restore-item={it.id} onClick={() => api.restoreItems([it.id])}>복원</button>
                : <button type="button" className="text-button danger" data-delete-item={it.id} onClick={() => api.removeItems([it.id])}>목록에서 삭제</button>}
            </div>;
  const addButton = !it.hidden && <button type="button" className={'button detail-add' + (sel ? '' : ' primary')} data-add={it.id} onClick={() => api.toggleSelection(it.id)}>{sel ? '코디에서 빼기' : '코디에 담기'}</button>;
  const view = <>
            {facts}
            {!it.hidden && <>
              {addButton}
              {sel && <p className="detail-note">Styling room에 담겨 있어요.</p>}
            </>}
            {manage}
  </>;

  if (docked) {
    // 탭에는 사진으로 알 수 없는 정보만 둔다. 색·무늬·핏(사진으로 보임), 용도·분위기(AI 전달용)는 상세 정보 창에서 본다
    const key = ([
      ['계절', a.season], ['소재', a.material], ['사이즈', a.purchase_size],
      ['비침', a.sheerness !== '없음' && a.sheerness], ['굽 높이', a.heel_height],
    ] as [string, ReactNode][]).filter(([, v]) => v);
    return (
      <div className="detail-docked" aria-labelledby="detail-title">
        <button ref={close} type="button" className="detail-close" aria-label="상세 닫기" onClick={api.closeDetail}>×</button>
        <div id="detail-body">
          {head}
          {key.length > 0 && <dl className="detail-key">{key.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {addButton}
          <div className="detail-more">
            <button type="button" className="text-button" data-detail-info onClick={() => api.setInfo(true)}>상세 정보</button>
            {!api.readOnly && <button type="button" className="text-button" data-edit-item={it.id} onClick={() => api.setEditing(it.id)}>정보 수정</button>}
            {repairButton}
            {it.source_url && <a className="text-button" href={it.source_url} target="_blank" rel="noopener noreferrer">상품 링크 <span aria-hidden="true">↗</span></a>}
          </div>
        </div>
        {editing
          ? <WideDialog className="detail-edit-dialog" eyebrow="EDIT" title={it.name} label={it.name + ' 정보 수정'} onClose={() => api.setEditing(null)}>{form}</WideDialog>
          : api.info && (
            <WideDialog className="detail-info-dialog" eyebrow={[categoryGroup(it.seg).label, itemSubtype(it)].filter(Boolean).join(' / ')} title={it.name} label={it.name + ' 상세 정보'} onClose={() => api.setInfo(false)}>
              <div className="detail-info">
                <figure className="detail-photo"><Photo it={it} /></figure>
                <div>{facts}{manage}</div>
              </div>
            </WideDialog>
          )}
        {repairDialog}
      </div>
    );
  }

  return <>
    {!collapsed && <div className="detail-scrim" id="detail-scrim" onClick={api.closeDetail} />}
    <aside className="detail-panel" id="detail-panel" role="dialog" aria-modal="false" aria-label={it.name} data-collapsed={collapsed}>
      <button type="button" className="detail-toggle" aria-expanded={!collapsed} aria-controls="detail-body"
        aria-label={collapsed ? '상세 정보 펼치기' : '상세 정보 접기'}
        onClick={() => setCollapsedItem(collapsed ? null : it.id)}><span aria-hidden="true">&gt;&gt;</span></button>
      <div className="detail-sheet" inert={collapsed}>
        <button ref={close} type="button" className="detail-close" aria-label="상세 닫기" onClick={api.closeDetail}>×</button>
        <div id="detail-body">{head}{editing ? form : view}</div>
      </div>
    </aside>
    {repairDialog}
  </>;
}

/** PC 넓은 창 (상세 정보·정보 수정). 기존 상세 패널 스타일을 그대로 쓴다 */
function WideDialog({ className, eyebrow, title, label, onClose, children }: { className: string; eyebrow: string; title: string; label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={'detail-panel wide-dialog ' + className} aria-label={label} onClose={onClose}>
      <div className="dialog-top"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>
        <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button></div>
      {children}
    </dialog>
  );
}
