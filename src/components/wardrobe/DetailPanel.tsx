'use client';
import { roomPath } from '@/lib/tour';
import { cleanCm, FIT_REF_KEY, isFitRef, measureFields, measuresOf } from '@/lib/measures';
import { CategoryFields } from './CategoryFields';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ITEM_FLOORS, cat, colorOf, itemGroup, itemSubtype, subtypeLabel } from '@/lib/wardrobe';
import { stylingAttrs, stylingFields } from '@/lib/styling-fields';
import { AttrColumns, readAttrColumns } from './AttrFields';
import { isMulti, splitValues, type OptionKey } from '@/lib/attr-options';
import { AttrIcon, ColorDot } from './AttrIcon';
import { ICON_KEYS } from '@/lib/attr-icons';
import type { ReactNode } from 'react';
import { Photo } from './ProductImage';
import { FramedPhoto } from './ListView';
import { useRouter } from 'next/navigation';
import { askConcierge } from '@/lib/consult-return';
import { isCandidate } from '@/lib/candidate';
import { PhoneIcon, type PhoneIconName } from '@/components/site/PhoneIcon';
import type { Api } from './types';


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
/** phone: 핸드폰에서 화면을 가득 채운다 (docs/screens/phone.md) */
/** sheet: PC에서 진열 벽 아래에서 올라오는 판에 핵심 정보만 넣는다. 전체 정보·수정은 넓은 창으로 띄운다 */
export function DetailPanel({ api, toast, sheet = false, phone = false }: { api: Api; toast: (m: string) => void; sheet?: boolean; phone?: boolean }) {
  const it = api.detail == null ? undefined : api.find(api.detail);
  const close = useRef<HTMLButtonElement>(null);
  const [collapsedItem, setCollapsedItem] = useState<number | null>(null);
  const router = useRouter();
  // 상세 판의 옷 관리 메뉴(⋯)를 연 옷: 다른 옷을 고르면 저절로 닫힌다
  const [menuItem, setMenuItem] = useState<number | null>(null);
  useEffect(() => {
    if (menuItem == null) return;
    const shut = (e: MouseEvent) => { if (!(e.target as Element).closest?.('.sheet-menu')) setMenuItem(null); };
    document.addEventListener('mousedown', shut);
    return () => document.removeEventListener('mousedown', shut);
  }, [menuItem]);
  const collapsed = it != null && collapsedItem === it.id;
  useEffect(() => {
    if (!it) return;
    close.current?.focus({ preventScroll: true });
    if (!sheet) return;
    // 판이 누른 액자를 가리면 진열 벽을 올려 액자가 판 위에 보이게 한다
    const r = requestAnimationFrame(() => {
      const frame = document.querySelector<HTMLElement>(`.wall-group [data-item="${it.id}"]`);
      const panel = close.current?.closest<HTMLElement>('.detail-bottom');
      const top = panel ? window.innerHeight - panel.offsetHeight : null;   // 올라오는 중에도 다 올라온 자리로 잰다
      const over = frame && top != null ? frame.getBoundingClientRect().bottom + 16 - top : 0;
      if (over > 0) frame!.closest('.wall-group')?.scrollBy({ top: over, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(r);
  }, [it?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && api.detail != null && !document.querySelector('dialog[open]')) { e.preventDefault(); api.closeDetail(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [api]);
  if (!it) return null;
  const a = stylingAttrs(it), sel = api.isSelected(it.id), editing = api.editing === it.id;

  const fields = stylingFields(it);

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    api.saveEdit(it.id, {
      name: String(d.get('name')).trim(), seg: String(d.get('seg')), option: String(d.get('option') || '').trim(),
      shop: String(d.get('shop') || '').trim(), bought_at: String(d.get('bought_at') || '') || null,
      attrs: {
        ...a,
        ...readAttrColumns(d, it),
        subtype: String(d.get('subtype') || ''),
        formality: '',
        purchase_size: String(d.get('purchase_size') || '').trim(), notes: String(d.get('notes') || '').trim(),
        // 실측(cm)과 기준 옷 표시 (이슈 #152). 칸이 없는 종류는 지금 값을 그대로 둔다
        ...Object.fromEntries(measureFields(it).map(([k]) => [k, cleanCm(d.get(k))])),
        ...(measureFields(it).length ? { [FIT_REF_KEY]: d.get(FIT_REF_KEY) ? '1' : '' } : {}),
      },
    });
    close.current?.focus();
  };
  const title = <>
          <span className="eyebrow">{[ITEM_FLOORS.find(([floor]) => floor === cat(it.seg)?.[2])?.[1], itemGroup(it).label, subtypeLabel(it) || "미분류"].filter(Boolean).join(' / ')}{it.hidden && ' · 삭제됨'}</span>
          <h2 id="detail-title">{it.name}</h2>
  </>;
  const head = <><figure className="detail-photo"><Photo it={it} /></figure>{title}</>;
  const form = (
            <form key={it.id} id="edit-form" className="edit-form edit-3col" onSubmit={save}>
              {/* 1열: 기본 · 구매 정보 */}
              <div className="edit-col">
                <label className="field">상품명<input name="name" defaultValue={it.name} required maxLength={100} /></label>
                <div className="detail-edit-grid detail-edit-categories"><CategoryFields initialSeg={it.seg} initialSubtype={itemSubtype(it)} initialStrap={it.attrs.bag_strap} /></div>
                <div className="edit-purchase">
                  <label className="field">구매 옵션<input name="option" defaultValue={it.option} maxLength={100} /></label>
                  <label className="field">구매 사이즈<input name="purchase_size" defaultValue={a.purchase_size || ''} maxLength={60} /></label>
                  <label className="field">마켓<input name="shop" defaultValue={it.shop} maxLength={100} /></label>
                  <label className="field">구매일<input type="date" name="bought_at" defaultValue={it.bought_at?.slice(0, 10)} /></label>
                </div>
                {measureFields(it).length > 0 && <fieldset className="edit-measures">
                  <legend>실측 · cm (선택)</legend>
                  {measureFields(it).map(([k, l]) => <label key={k} className="field">{l}<input name={k} type="number" min={1} max={300} step={0.5} defaultValue={a[k as keyof typeof a] || ''} /></label>)}
                  <label className="edit-fit-ref"><input type="checkbox" name={FIT_REF_KEY} defaultChecked={isFitRef(it)} />잘 맞는 기준 옷이에요</label>
                </fieldset>}
                <label className="field">비고<textarea name="notes" defaultValue={a.notes || ''} maxLength={500} rows={2} /></label>
                <div className="edit-actions"><button type="submit" className="button primary">저장</button><button type="button" className="button" data-cancel-edit onClick={() => api.setEditing(null)}>취소</button></div>
              </div>
              {/* 2열: 색 · 소재 · 스타일, 3열: 모양 (그림 버튼) */}
              <AttrColumns it={it} a={a} toast={toast} />
            </form>
  );
  const groups: [title: string, rows: [string, FactValue][], columns: boolean][] = [
    ['스타일', [['계절', a.season], ['용도', a.tpo], ['분위기', a.mood], ['디테일', a.detail]], true],
    ['색 · 소재', [['색상', [<span key="c" className="dots"><ColorDot color={colorOf(it)} /></span>, colorOf(it)]], ['포인트', [<ColorDot key="p" color={a.point} />, a.point]], ['소재', a.material], ['무늬', [<AttrIcon key="pt" k="pattern" v={a.pattern} size={24} />, a.pattern]], ['비침', a.sheerness]], true],
    ['모양', fields.filter(([key]) => !['detail', 'sheerness'].includes(key)).map(([key, label]): [string, FactValue] => [label, ICON_KEYS.includes(key as OptionKey) ? [<span key={key} className="dots">{(isMulti(key as OptionKey) ? splitValues(key as OptionKey, a[key]) : [a[key]]).map(v => <AttrIcon key={v} k={key} v={v} it={it} size={26} />)}</span>, a[key]] : a[key]]), true],
    ['비고', [['메모', a.notes], ['실측', Object.entries(measuresOf(it)).map(([l, v]) => `${l} ${v}`).join(' · ')], ['기준 옷', isFitRef(it) ? '잘 맞는 기준 옷' : ''], ['사이즈', a.purchase_size], ['마켓', it.shop], ['구매일', it.bought_at?.slice(0, 10)]], false],
  ];
  const factList = <>{groups.map(([t, rows, columns]) => <Facts key={t} title={t} columns={columns} rows={rows} />)}</>;
  const link = it.source_url && <a className="detail-link" href={it.source_url} target="_blank" rel="noopener noreferrer">상품 링크 열기 <span aria-hidden="true">↗</span></a>;
  const facts = <>{factList}{link}</>;
  // 찜한 옷(아직 사지 않은 옷)은 옷장에 없으므로 고치기 · 지우기 · 수선을 두지 않는다 (찜한 옷에서 「샀어요」 · 「안 살래요」)
  const held = isCandidate(it);
  const canRepair = !api.readOnly && !held && api.dataMode === 'supabase' && it.prepared && !it.hidden && !!it.image;
  // 수선은 컨시어지 새 상담에서 이 옷으로 시작한다 (진열 중인 옷만, 주인만)
  const canAskRepair = !api.readOnly && !held && it.prepared && !it.hidden && !!it.image;
  const repairButton = canAskRepair && <button type="button" className="text-button" onClick={() => { askConcierge({ flow: 'repair', id: it.id }); router.push(roomPath('/ai')); }}>수선 맡기기</button>;
  const manage = !api.readOnly && !held && <div className="detail-manage">
              <button type="button" className="text-button" data-edit-item={it.id} onClick={() => api.setEditing(it.id)}>정보 수정</button>
              {repairButton}
              {canRepair && (api.misfitIds.has(it.id)
                ? <><button type="button" className="text-button" onClick={() => api.wearAgain(it.id)}>다시 입기</button>
                  <button type="button" className="text-button danger" onClick={() => api.discard(it.id)}>폐기</button></>
                : <button type="button" className="text-button" onClick={() => api.toBin(it)}>수거함에 넣기</button>)}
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

  if (phone) {
    const toAi = (flow: 'atelier' | 'repair') => { askConcierge(flow === 'repair' ? { flow, id: it.id } : { flow, ids: [it.id] }); router.push(roomPath('/ai')); };
    const acts: [label: string, icon: PhoneIconName, act: () => void][] = api.readOnly ? [] : [
      ['코디 추천', 'hanger', () => toAi('atelier')],
      ...(held ? [] : [['정보 수정', 'pen', () => api.setEditing(it.id)]] as [string, PhoneIconName, () => void][]),
      ...(canAskRepair ? [['수선 맡기기', 'iron', () => toAi('repair')]] as [string, PhoneIconName, () => void][] : []),
      ...(!canRepair ? [] : api.misfitIds.has(it.id)
        ? [['다시 입기', 'box', () => api.wearAgain(it.id)], ['폐기', 'trash', () => api.discard(it.id)]] as [string, PhoneIconName, () => void][]
        : [['수거함', 'box', () => api.toBin(it)]] as [string, PhoneIconName, () => void][]),
    ];
    return (
      <section className="phone-page" role="dialog" aria-label={it.name}>
        <header className="phone-head">
          <button ref={close} type="button" className="phone-icon" aria-label="뒤로" onClick={() => (editing ? api.setEditing(null) : api.closeDetail())}><PhoneIcon name="back" size={22} /></button>
          <h1>{editing ? '정보 수정' : ''}</h1>
        </header>
        <div className="phone-body phone-item" id="detail-body">
          {editing ? form : <>
            <figure className="phone-item-photo"><FramedPhoto it={it} className="phone-item-img" /></figure>
            {title}
            {link}
            {acts.length > 0 && <div className="phone-acts">{acts.map(([label, icon, act]) => <button key={label} type="button" onClick={act}><i><PhoneIcon name={icon} /></i>{label}</button>)}</div>}
            {factList}
            {!api.readOnly && !held && (it.hidden
              ? <button type="button" className="phone-text" onClick={() => api.restoreItems([it.id])}>복원</button>
              : <button type="button" className="phone-text danger" onClick={() => api.removeItems([it.id])}>목록에서 삭제</button>)}
          </>}
        </div>
        {!editing && !it.hidden && <footer className="phone-foot"><button type="button" className="phone-main" onClick={() => api.toggleSelection(it.id)}>{sel ? 'Styling room에서 빼기' : 'Styling room에 담기'}</button></footer>}
      </section>
    );
  }

  if (sheet) {
    // 판 왼쪽에 사진(판 높이에 맞춘다), 가운데에 옷 정보를 모두 둔다. 정보는 가로로 긴 판에 맞춰 묶음 제목 아래 이름 위 · 값 아래로 옆으로 잇는다.
    // 옷 정보가 아닌 일(정보 수정 · 수선 · 수거함 · 삭제)은 ⋯ 메뉴에 모으고, 오른쪽 끝에는 옆 서랍으로 보내는 「Styling room에 담기」만 둔다
    const cells = groups.map(([t, rows]) => [t, rows.filter(([, v]) => factText(v))] as const).filter(([, rows]) => rows.length);
    const menuOpen = menuItem === it.id;
    return (
      <aside className="detail-bottom" role="dialog" aria-modal="false" aria-labelledby="detail-title">
        <div className="sheet-corner">
          {manage && <div className="sheet-menu">
            <button type="button" className="sheet-menu-button" aria-label="옷 관리" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuItem(menuOpen ? null : it.id)}>⋯</button>
            {menuOpen && <div className="sheet-menu-list" role="menu" onClick={() => setMenuItem(null)}>{manage}</div>}
          </div>}
          <button ref={close} type="button" className="detail-close" aria-label="상세 닫기" onClick={api.closeDetail}>×</button>
        </div>
        <div id="detail-body">
          <figure className="sheet-photo"><FramedPhoto it={it} className="sheet-img" /></figure>
          <div className="sheet-main">
            {title}
            {link}
            <dl className="sheet-facts">
              {cells.map(([t, rows]) => <div key={t} className="sheet-group">
                <p className="facts-title">{t}</p>
                <div className="sheet-cells">
                  {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{Array.isArray(v) ? <span className="fact-with-icon">{v[0]}{v[1]}</span> : factText(v)}</dd></div>)}
                </div>
              </div>)}
            </dl>
          </div>
          {!it.hidden && <button type="button" className="sheet-add" aria-pressed={sel} data-add={it.id} onClick={() => api.toggleSelection(it.id)}>
            <span>Styling room에<br />{sel ? '담겼어요' : '담기'} <i aria-hidden="true">{sel ? '✓' : '→'}</i></span>
          </button>}
        </div>
        {editing
          ? <WideDialog className="detail-edit-dialog" eyebrow="EDIT" title={it.name} label={it.name + ' 정보 수정'} onClose={() => api.setEditing(null)}>{form}</WideDialog>
          : api.info && (
            <WideDialog className="detail-info-dialog" eyebrow={[itemGroup(it).label, subtypeLabel(it)].filter(Boolean).join(' / ')} title={it.name} label={it.name + ' 상세 정보'} onClose={() => api.setInfo(false)}>
              <div className="detail-info">
                <figure className="detail-photo"><Photo it={it} /></figure>
                <div>{facts}{manage}</div>
              </div>
            </WideDialog>
          )}
      </aside>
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
