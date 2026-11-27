'use client';
// 프레싱 룸 확인 대기 결과 고치기 (예전 화면 AiDesk · 새 상담 화면 Consult가 같이 쓴다). 정보 수정 창과 같은 칸이다.
import { useEffect, useRef, useState } from 'react';
import { imgUrl } from '@/lib/img-url';
import type { PressEdit, PressingResult } from '@/lib/ai-jobs';
import type { Item, Seg } from '@/lib/wardrobe';
import { CategoryFields } from '@/components/wardrobe/CategoryFields';
import { AttrColumns, readAttrColumns } from '@/components/wardrobe/AttrFields';

/** 확인 대기 결과 고치기: 정보 수정 창과 같은 칸. 저장하면 바꾼 칸이 「직접」이 된다 */
export function PressEditForm({ r, toast, onSave, onCancel }: { r: PressingResult; toast: (m: string) => void; onSave: (e: PressEdit) => Promise<void>; onCancel: () => void }) {
  const [category, setCategory] = useState({ seg: r.seg as Seg, subtype: r.subtype ?? '' });
  const [busy, setBusy] = useState(false);
  const a = r.attrs ?? {};
  // 분류에 맞는 칸을 그리기 위한 임시 옷 (지금 값으로 칸을 채운다)
  const draft = { id: r.clothes_id, seg: category.seg, name: r.name, option: r.option ?? '', attrs: { ...a, subtype: category.subtype } } as unknown as Item;
  return (
    <form className="press-edit edit-3col" onSubmit={async e => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      setBusy(true);
      await onSave({
        name: String(d.get('name') || ''), seg: String(d.get('seg') || ''), subtype: String(d.get('subtype') || ''), option: String(d.get('option') || ''),
        attrs: { ...a, ...readAttrColumns(d, draft), purchase_size: String(d.get('purchase_size') || '').trim() },
      });
      setBusy(false);
    }}>
      <div className="edit-col">
        <label className="field">이름<input name="name" defaultValue={r.name} required maxLength={100} /></label>
        <div className="detail-edit-categories"><CategoryFields initialSeg={r.seg as Seg} initialSubtype={r.subtype ?? ''} onChange={(seg, subtype) => setCategory({ seg, subtype })} /></div>
        <div className="edit-purchase">
          <label className="field">옵션<input name="option" defaultValue={r.option ?? ''} maxLength={100} /></label>
          <label className="field">구매 사이즈<input name="purchase_size" defaultValue={a.purchase_size ?? ''} maxLength={60} /></label>
        </div>
        <div className="edit-actions"><button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button><button type="button" className="button" onClick={onCancel}>취소</button></div>
      </div>
      <AttrColumns it={draft} a={a} toast={toast} />
    </form>
  );
}


/** 새 상담 화면의 「정보 고치기」 창: 만든 상품컷 옆에 같은 서식을 띄운다 */
export function PressEditDialog({ r, toast, onSave, onClose }: { r: PressingResult; toast: (m: string) => void; onSave: (e: PressEdit) => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="detail-panel wide-dialog press-edit-dialog" aria-label={r.name + ' 정보 고치기'} onClose={onClose}>
      <div className="dialog-top"><div><span className="eyebrow">PRESSING ROOM</span><h2>{r.name}</h2></div>
        <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button></div>
      <div className="press-edit-body">
        {/* eslint-disable-next-line @next/next/no-img-element -- 상품컷 고정 주소(/img) */}
        <figure className="press-edit-photo"><img src={imgUrl(r.image)} alt={r.name + ' 상품컷'} /></figure>
        <PressEditForm r={r} toast={toast} onSave={onSave} onCancel={() => ref.current?.close()} />
      </div>
    </dialog>
  );
}
