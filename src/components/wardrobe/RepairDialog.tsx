'use client';
// 옷 수선 맡기기: 진열 중인 옷의 상품컷을 다시 만든다.
// 새 사진이나 상품 링크를 넣으면 그것으로, 없으면 지금 상품컷과 고칠 점으로 만든다. 결과는 컨시어지 100 프레싱 룸에서 확인한 뒤 진열에 건다.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { requestRepair } from '@/app/ai-job-actions';
import type { Item } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import { shrinkPhoto } from './shrink';
import { announceJobs } from '@/components/site/ConciergeBell';

export function RepairDialog({ it, onClose, toast }: { it: Item; onClose: () => void; toast: (m: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f); setPreview(f ? URL.createObjectURL(f) : '');
    if (f) setLink('');
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file && !link.trim() && !memo.trim()) return toast('새 사진·링크나 고칠 점을 적어 주세요.');
    setBusy(true);
    try {
      const d = new FormData();
      d.set('clothes_id', String(it.id));
      d.set('memo', memo.trim());
      if (file) d.set('photo', await shrinkPhoto(file));
      else if (link.trim()) d.set('link', link.trim());
      const r = await requestRepair(d);
      if (!r.ok) return toast(('error' in r && r.error) || '수선을 맡기지 못했어요.');
      toast('수선을 맡겼어요. 컨시어지 100 프레싱 룸에서 확인한 뒤 진열에 걸 수 있어요.');
      announceJobs();
      ref.current?.close();
    } finally { setBusy(false); }
  };

  return (
    <dialog ref={ref} className="detail-panel wide-dialog repair-dialog" aria-label={it.name + ' 수선 맡기기'} onClose={onClose}>
      <div className="dialog-top"><div><span className="eyebrow">ALTERATION</span><h2>{it.name}</h2></div>
        <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button></div>
      <form className="repair-form" onSubmit={submit}>
        <div className="repair-photos">
          <figure><Photo it={it} /><figcaption>지금 상품컷</figcaption></figure>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- 고른 사진의 미리보기(브라우저 안의 주소) */}
            {preview ? <img src={preview} alt="새 사진" /> : <span className="repair-empty">새 사진 없음<br />지금 상품컷과 고칠 점으로 고쳐요</span>}
            <figcaption>새 사진 (선택)</figcaption>
          </figure>
        </div>
        <div className="repair-fields">
          <label className="field">새 사진
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => pick(e.target.files?.[0] ?? null)} />
          </label>
          <label className="field">또는 상품 링크
            <input type="url" value={link} disabled={!!file} onChange={e => setLink(e.target.value)} placeholder="https://" />
          </label>
          <label className="field">고칠 점
            <textarea rows={3} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 색은 차콜, 소재는 부클. 지금 상품컷은 블랙 옵션 사진이에요." />
          </label>
          <p className="muted">만든 상품컷은 바로 바뀌지 않아요. 컨시어지에서 보고 「진열에 걸기」를 눌러야 바뀌고, 지금 상품컷은 지우지 않아요.</p>
          <div className="edit-actions">
            <button type="submit" className="button primary" disabled={busy}>{busy ? '맡기는 중…' : '수선 맡기기'}</button>
            <button type="button" className="button" onClick={() => ref.current?.close()}>닫기</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
