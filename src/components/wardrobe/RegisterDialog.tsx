'use client';
import { forwardRef, useState, type FormEvent } from 'react';
import { registerItem } from '@/app/actions';
import { CATS, type Item, type Seg } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from './storage';

/** 옷 직접 등록. Supabase가 있으면 Storage+DB, 없으면 이 브라우저에 저장 */
export const RegisterDialog = forwardRef<HTMLDialogElement, { dataMode: 'supabase' | 'local'; onAdded: (it: Item) => void; toast: (m: string) => void }>(
  function RegisterDialog({ dataMode, onAdded, toast }, ref) {
    const [preview, setPreview] = useState('');
    const [busy, setBusy] = useState(false);
    const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();

    const submit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget, d = new FormData(form), file = d.get('image') as File;
      if (!file?.size) return toast('사진을 먼저 골라 주세요.');
      const base = { seg: String(d.get('seg')) as Seg, name: String(d.get('name')).trim(), option: String(d.get('option') || '').trim() };
      setBusy(true);
      try {
        if (dataMode === 'supabase') {
          const r = await registerItem(d);
          if (!r.ok) return toast(r.error || '등록하지 못했어요.');
          onAdded(blank({ ...base, id: r.id!, image: r.path!, src: preview }));
        } else {
          if (file.size > 2 * 1024 * 1024) return toast('브라우저 저장은 2MB 이하 사진만 돼요.');
          const it = blank({ ...base, id: Date.now(), src: preview });
          const list = readLS<Item[]>(KEYS.userItems, []);
          if (!writeLS(KEYS.userItems, [...list, it])) return toast('저장 공간이 부족해요. 사진 용량을 줄여 주세요.');
          onAdded(it);
        }
        form.reset(); setPreview(''); close(); toast('내 옷장에 추가했어요.');
      } finally { setBusy(false); }
    };

    return (
      <dialog ref={ref} id="register-dialog" aria-labelledby="register-title">
        <div className="dialog-top"><div><span className="eyebrow">NEW ARRIVAL</span><h2 id="register-title">Add to your collection</h2></div>
          <button className="close" aria-label="닫기" onClick={close}>×</button></div>
        <p className="muted" style={{ fontSize: 12 }}>사진과 정보를 직접 등록해요. 자동 분류·배경 제거는 아직 연결되지 않았어요.</p>
        <form onSubmit={submit}>
          <label className="field">상품 사진<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required
            onChange={e => { const f = e.target.files?.[0]; if (!f) return setPreview(''); const r = new FileReader(); r.onload = () => setPreview(String(r.result)); r.readAsDataURL(f); }} /></label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img className="upload-preview" src={preview} alt="등록할 옷 사진" />}
          <label className="field">이름<input name="name" required maxLength={100} placeholder="예: 아이보리 리브 니트" /></label>
          <div className="form-grid">
            <label className="field">카테고리<select name="seg">{CATS.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>
            <label className="field">색상 · 사이즈<input name="option" maxLength={100} placeholder="예: 아이보리 / FREE" /></label>
          </div>
          <p className="prototype-note">{dataMode === 'supabase' ? '옷장 DB에 저장돼요.' : '지금은 이 브라우저에만 저장돼요.'}</p>
          <button className="button primary" type="submit" disabled={busy}>{busy ? '올리는 중…' : '옷장에 추가'}</button>
        </form>
      </dialog>
    );
  });

const blank = (p: Partial<Item> & Pick<Item, 'id' | 'seg' | 'name' | 'option'>): Item => ({
  shop: '내 옷', bought_at: null, source: 'photo', source_url: null, prepared: true, image: null, thumb_url: null,
  original: null, bounds: null, fit: null, attrs: {}, hidden: false, ...p,
});
