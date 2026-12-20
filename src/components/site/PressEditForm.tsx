'use client';
// 프레싱 룸 확인 대기 결과 고치기 (상담 화면 Consult가 쓴다). 정보 수정 창과 같은 칸이다.
import { useState } from 'react';
import type { PressEdit, PressingResult } from '@/lib/ai-jobs';
import type { Item, Seg } from '@/lib/wardrobe';
import { CategoryFields } from '@/components/wardrobe/CategoryFields';
import { AttrColumns, AttrTabBar, readAttrColumns, type AttrTab } from '@/components/wardrobe/AttrFields';

/** 확인 대기 결과 고치기: 정보 수정 창과 같은 칸. 저장하면 바꾼 칸이 「직접」이 된다 */
export function PressEditForm({ r, toast, submit = '저장', onSave, onCancel }: { /** 확인 버튼 이름. 바로 저장하지 않고 한 번 더 확인받는 곳에서는 다르게 적는다 */ submit?: string; r: PressingResult; toast: (m: string) => void; onSave: (e: PressEdit) => Promise<void>; onCancel: () => void }) {
  const [category, setCategory] = useState({ seg: r.seg as Seg, subtype: r.subtype ?? '' });
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<AttrTab>('info');
  const a = r.attrs ?? {};
  // 분류에 맞는 칸을 그리기 위한 임시 옷 (지금 값으로 칸을 채운다)
  const draft = { id: r.clothes_id, seg: category.seg, name: r.name, option: r.option ?? '', attrs: { ...a, subtype: category.subtype } } as unknown as Item;
  return (
    // 이름은 필수라, 다른 탭에서 비운 채 저장하면 정보 탭으로 돌아가 알린다
    <form className="press-edit edit-3col attr-tabbed" data-tab={tab} onInvalidCapture={() => setTab('info')} onSubmit={async e => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      setBusy(true);
      await onSave({
        name: String(d.get('name') || ''), seg: String(d.get('seg') || ''), subtype: String(d.get('subtype') || ''), option: String(d.get('option') || ''),
        attrs: { ...a, ...readAttrColumns(d, draft), purchase_size: String(d.get('purchase_size') || '').trim() },
      });
      setBusy(false);
    }}>
      <AttrTabBar tab={tab} onTab={setTab} />
      <div className="attr-body">
      <div className="edit-col tab-info">
        <label className="field">이름<input name="name" defaultValue={r.name} required maxLength={100} /></label>
        <div className="detail-edit-categories"><CategoryFields initialSeg={r.seg as Seg} initialSubtype={r.subtype ?? ''} initialStrap={a.bag_strap} onChange={(seg, subtype) => setCategory({ seg, subtype })} /></div>
        <div className="edit-purchase">
          <label className="field">옵션<input name="option" defaultValue={r.option ?? ''} maxLength={100} /></label>
          <label className="field">구매 사이즈<input name="purchase_size" defaultValue={a.purchase_size ?? ''} maxLength={60} /></label>
        </div>
      </div>
      {/* 옷 정보 서식과 같은 탭: 정보 / 색 · 소재 · 스타일 / 모양 */}
      <AttrColumns it={draft} a={a} toast={toast} />
      <div className="edit-actions"><button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중…' : submit}</button><button type="button" className="button" onClick={onCancel}>취소</button></div>
      </div>
    </form>
  );
}


