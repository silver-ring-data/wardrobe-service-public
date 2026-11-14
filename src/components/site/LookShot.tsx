'use client';
import { useRef, useState } from 'react';
import { requestLookImage } from '@/app/ai-job-actions';
import { HAIRS, LOOK_MODELS } from '@/lib/look-options';

export type ShotTarget = { look_id?: string; title: string; item_ids: number[] };

/**
 * 착샷 만들기 창. 모델(4종, 「현재 나의 외형」은 개발 예정)과 헤어를 고르고 AI 작업함에 요청을 넣는다.
 * prepare: 룩북에 아직 없는 코디는 요청 전에 저장해 look_id를 받아 온다 (착샷을 룩북에 붙이기 위해)
 */
export function useLookShot(onDone: (msg: string) => void, prepare?: (t: ShotTarget) => Promise<string | null>) {
  const ref = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<ShotTarget | null>(null);
  const [model, setModel] = useState('face');
  const [hair, setHair] = useState('auto');
  const [busy, setBusy] = useState(false);
  const open = (t: ShotTarget) => { setTarget(t); requestAnimationFrame(() => ref.current?.showModal()); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      let lookId = target.look_id;
      if (!lookId && prepare) lookId = (await prepare(target)) ?? undefined;
      const r = await requestLookImage({ ...target, look_id: lookId, model, hair });
      if (!r.ok) return onDone(r.error);
      ref.current?.close();
      onDone(`「${target.title}」 착샷을 요청했어요. 답장이 오면 AI 작업함과 룩북에 붙어요.`);
    } finally { setBusy(false); }
  };
  const dialog = (
    <dialog ref={ref} className="look-shot" aria-labelledby="look-shot-title" onClick={e => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <form onSubmit={submit}>
        <span className="eyebrow">LOOK SHOT</span>
        <h3 id="look-shot-title">{target?.title} 착샷 만들기</h3>
        <fieldset className="look-shot-models">
          <legend>누가 입을까요?</legend>
          {LOOK_MODELS.map(m => {
            const disabled = 'disabled' in m;
            return (
              <label key={m.key} data-disabled={disabled}>
                <input type="radio" name="model" value={m.key} checked={model === m.key} disabled={disabled} onChange={() => setModel(m.key)} />
                <span>{m.label}<small>{m.note}</small></span>
              </label>
            );
          })}
        </fieldset>
        <label className="field">헤어
          <select value={hair} onChange={e => setHair(e.target.value)}>
            {HAIRS.map(h => <option key={h.key} value={h.key}>{h.label}</option>)}
          </select>
        </label>
        <p className="muted">이미지 생성은 구독 사용량을 써요. 한 장에 1~3분 걸려요.</p>
        <div className="button-row">
          <button type="button" className="quiet" onClick={() => ref.current?.close()}>닫기</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? '부치는 중…' : '착샷 부탁하기'}</button>
        </div>
      </form>
    </dialog>
  );
  return { open, dialog };
}
