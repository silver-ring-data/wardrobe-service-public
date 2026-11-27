'use client';
// Hold 이후 흐름의 창 두 개 (이슈 #160).
// HoldNoteDialog: Hold 옷에 나중에 알게 된 것(실측 · 판매자 답)과 참고 링크를 적고, 그것으로 판정을 다시 맡긴다.
// MisfitDialog: 받아 보니 맞지 않은 옷을 기록한다. 까닭은 다음 구매 상담에서 PC 작업자가 근거로 쓴다(src/lib/misfits.ts).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HOLD_NOTE_MAX, MAX_REFS, type HoldInfo } from '@/lib/candidate';
import { MISFIT_NOTE_MAX, MISFIT_REASONS, type MisfitReason } from '@/lib/misfit-options';
import type { Item } from '@/lib/wardrobe';
import { Photo } from './ProductImage';

function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return ref;
}

const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u; } };

export function HoldNoteDialog({ it, info, onSave, onClose }: {
  it: Item; info: HoldInfo; onClose: () => void;
  /** 저장한다. rejudge면 저장한 뒤 판정을 다시 맡긴다. 성공하면 true */
  onSave: (v: { notes: string; refs: string[] }, rejudge: boolean) => Promise<boolean>;
}) {
  const ref = useModal();
  const [notes, setNotes] = useState(info.notes);
  const [refs, setRefs] = useState(info.refs.join('\n'));
  const [busy, setBusy] = useState(false);
  const links = refs.split(/\s+/).map(s => s.trim()).filter(Boolean);
  const bad = links.filter(u => !/^https:\/\/\S+$/.test(u));
  const save = async (e: FormEvent, rejudge = false) => {
    e.preventDefault();
    if (bad.length) return;
    setBusy(true);
    try { if (await onSave({ notes: notes.trim(), refs: links.slice(0, MAX_REFS) }, rejudge)) ref.current?.close(); } finally { setBusy(false); }
  };
  return (
    <dialog ref={ref} className="detail-panel wide-dialog hold-dialog" aria-label={it.name + ' 메모와 다시 판정'} onClose={onClose}>
      <div className="dialog-top"><div><span className="eyebrow">ON HOLD</span><h2>{it.name}</h2></div>
        <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button></div>
      <form className="hold-dialog-body" onSubmit={e => void save(e)}>
        <figure className="hold-dialog-photo"><Photo it={it} /></figure>
        <div className="hold-dialog-fields">
          {info.source_url && <p className="muted">상품 링크 <a href={info.source_url} target="_blank" rel="noopener noreferrer">{hostOf(info.source_url)} ↗</a></p>}
          <label className="field">알게 된 것
            <textarea rows={4} maxLength={HOLD_NOTE_MAX} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder={'예: 판매자 실측 총장 53cm · 가슴단면 45cm\n퍼 근접샷을 받아 보니 촘촘해요'} />
          </label>
          <label className="field">참고 링크 · 한 줄에 하나 (최대 {MAX_REFS}개)
            <textarea rows={2} value={refs} onChange={e => setRefs(e.target.value)} placeholder="같은 옷으로 보이는 다른 판매 글이나 후기 https://…" aria-invalid={bad.length > 0} />
          </label>
          {bad.length > 0 && <p className="form-error" role="alert">https로 시작하는 주소만 넣어 주세요: {bad[0]}</p>}
          <p className="muted">다시 판정을 맡기면 지금 상품컷과 적어 주신 내용으로 103 프라이빗 상담실이 다시 봐 드려요. 처음 상담에 이어서 보여 드려요.</p>
          <div className="edit-actions">
            <button type="button" className="button primary" disabled={busy || bad.length > 0} onClick={e => void save(e, true)}>{busy ? '맡기는 중…' : '저장하고 다시 판정받기'}</button>
            <button type="submit" className="button" disabled={busy || bad.length > 0}>저장만 하기</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}

export type MisfitReport = { reasons: MisfitReason[]; note: string; returned: boolean };

export function MisfitDialog({ it, from, onSubmit, onClose }: {
  it: Item; from: 'held' | 'wardrobe'; onClose: () => void;
  /** 기록한다. 성공하면 true */
  onSubmit: (r: MisfitReport) => Promise<boolean>;
}) {
  const ref = useModal();
  const [reasons, setReasons] = useState<MisfitReason[]>([]);
  const [note, setNote] = useState('');
  const [returned, setReturned] = useState(true);
  const [busy, setBusy] = useState(false);
  const toggle = (r: MisfitReason) => setReasons(xs => xs.includes(r) ? xs.filter(x => x !== r) : [...xs, r]);
  const empty = !reasons.length && !note.trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (empty) return;
    setBusy(true);
    try { if (await onSubmit({ reasons, note: note.trim(), returned })) ref.current?.close(); } finally { setBusy(false); }
  };
  return (
    <dialog ref={ref} className="detail-panel wide-dialog hold-dialog" aria-label={it.name + ' 맞지 않았던 점 기록'} onClose={onClose}>
      <div className="dialog-top"><div><span className="eyebrow">FITTING NOTE</span><h2>{it.name}</h2></div>
        <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button></div>
      <form className="hold-dialog-body" onSubmit={submit}>
        <figure className="hold-dialog-photo"><Photo it={it} /></figure>
        <div className="hold-dialog-fields">
          <fieldset className="misfit-reasons">
            <legend>맞지 않았던 점</legend>
            {MISFIT_REASONS.map(r => <button key={r} type="button" aria-pressed={reasons.includes(r)} onClick={() => toggle(r)}>{r}</button>)}
          </fieldset>
          <label className="field">자세히 (선택)
            <textarea rows={3} maxLength={MISFIT_NOTE_MAX} value={note} onChange={e => setNote(e.target.value)} placeholder="예: 퍼가 사진보다 빈약하고, 밑단이 골반 아래로 내려와요" />
          </label>
          <fieldset className="misfit-keep">
            <legend>이 옷은</legend>
            <label><input type="radio" name="returned" checked={returned} onChange={() => setReturned(true)} />반품했어요 {from === 'held' ? '· Hold에서 빼요' : '· 진열에서 내려요'}</label>
            <label><input type="radio" name="returned" checked={!returned} onChange={() => setReturned(false)} />가지고 있어요 {from === 'held' ? '· 옷장에 들여요' : '· 진열은 그대로예요'}</label>
          </fieldset>
          <p className="muted">적어 주신 점은 다음 구매 상담에서 같은 걱정이 있는 옷을 볼 때 짚어 드려요.</p>
          <div className="edit-actions">
            <button type="submit" className="button primary" disabled={busy || empty}>{busy ? '남기는 중…' : '기록 남기기'}</button>
            <button type="button" className="button" onClick={() => ref.current?.close()}>닫기</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
