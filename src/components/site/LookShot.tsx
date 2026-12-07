'use client';
import { announceJobs } from './ConciergeBell';
import { useEffect, useRef, useState } from 'react';
import { getModelFaceView, requestLookImage, type ModelFaceView } from '@/app/ai-job-actions';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS, SHOT_MEMO_MAX, SHOT_TIMES } from '@/lib/look-options';

export type ShotTarget = { look_id?: string; title: string; item_ids: number[] };

const faceLabel = (key: string) => FACE_STYLES.find(f => f.key === key)?.label ?? key;

/**
 * 착샷 요청 입력: 모델(4종, 「현재 나의 외형」은 개발 예정), 얼굴 있는 AI 모델이면 이번에 쓸 얼굴, 헤어, 배경(직접 적기 가능), 시간대, 메모.
 * 착샷 만들기 창과 컨시어지 「새 요청 · 착샷」이 함께 쓴다.
 * 착샷은 완성돼도 룩북에 저절로 실리지 않는다. 컨시어지에서 보고 「룩북에 저장」(룩북 코디였다면 「룩북 착샷 바꾸기」)을 눌러야 실린다.
 */
export function ShotForm({ target, onDone, onCancel }: { target: ShotTarget; onDone: (msg: string, ok: boolean) => void; onCancel?: () => void }) {
  const [model, setModel] = useState('face');
  const [hair, setHair] = useState('auto');
  const [background, setBackground] = useState('studio');
  const [backgroundNote, setBackgroundNote] = useState('');
  const [time, setTime] = useState('auto');
  const [memo, setMemo] = useState('');
  const [faces, setFaces] = useState<ModelFaceView>(null);
  const [face, setFace] = useState('');
  const [busy, setBusy] = useState(false);
  // 얼굴 보관함을 읽어 기본 얼굴을 먼저 고른다
  useEffect(() => {
    getModelFaceView().then(v => { setFaces(v); setFace(f => f || v?.current?.image || ''); }).catch(() => {});
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await requestLookImage({ ...target, model, hair, background, background_note: backgroundNote, time, memo, ...(model === 'face' && face ? { face } : {}) });
      if (!r.ok) return onDone(r.error, false);
      onDone(`「${target.title}」 착샷을 요청했어요. 도착하면 컨시어지에서 보고 갤러리에 저장할 수 있어요.`, true);
    } finally { setBusy(false); }
  };
  const library = faces?.library ?? [];
  return (
    <form className="shot-form" onSubmit={submit}>
      {/* 왼쪽: 누가 입을지(모델·얼굴) / 오른쪽: 어떻게 찍을지(헤어·배경)와 요청 */}
      <div className="shot-who">
      <fieldset className="look-shot-models">
        <legend>어느 모델에게 입혀 드릴까요?</legend>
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
      {model === 'face' && (
        <fieldset className="shot-faces">
          <legend>얼굴</legend>
          {library.length ? <div className="shot-face-list">{library.map(f => (
            <label key={f.image} title={faceLabel(f.style)}>
              <input type="radio" name="face" value={f.image} checked={face === f.image} onChange={() => setFace(f.image)} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.src} alt="" loading="lazy" />
              <span>{faceLabel(f.style)}{faces?.current?.image === f.image && <small> · 기본</small>}</span>
            </label>
          ))}</div> : <p className="muted">얼굴 보관함이 비어 있어요. 설정의 「매장 모델」에서 얼굴 샘플을 먼저 만들어 주세요.</p>}
        </fieldset>
      )}
      </div>
      <div className="shot-how">
      <label className="field">헤어
        <select value={hair} onChange={e => setHair(e.target.value)}>
          {HAIRS.map(h => <option key={h.key} value={h.key}>{h.label}</option>)}
        </select>
      </label>
      <label className="field">배경
        <select value={background} onChange={e => setBackground(e.target.value)}>
          {BACKGROUNDS.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}
        </select>
      </label>
      {background === 'custom' && <label className="field">원하는 배경
        <input value={backgroundNote} maxLength={80} placeholder="예: 벚꽃이 핀 한강 산책로" onChange={e => setBackgroundNote(e.target.value)} />
      </label>}
      <label className="field">시간대
        <select value={time} onChange={e => setTime(e.target.value)}>
          {SHOT_TIMES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </label>
      <label className="field">메모 (선택)
        <textarea value={memo} maxLength={SHOT_MEMO_MAX} rows={2} placeholder="예: 가방은 어깨에 메고, 걷는 듯한 자세로 부탁드려요" onChange={e => setMemo(e.target.value)} />
      </label>
      <p className="muted">이미지 생성은 구독 사용량을 써요. 한 장에 1~3분 걸려요.</p>
      <div className="button-row">
        {onCancel && <button type="button" className="quiet" onClick={onCancel}>닫기</button>}
        <button type="submit" className="button primary" disabled={busy || target.item_ids.length < 2 || (model === 'face' && !face) || (background === 'custom' && !backgroundNote.trim())}>{busy ? '요청하는 중…' : '착샷 요청하기'}</button>
      </div>
      </div>
    </form>
  );
}

/** 착샷 만들기 창 (룩북·코디 제안에서 연다) */
export function useLookShot(onDone: (msg: string) => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<ShotTarget | null>(null);
  const open = (t: ShotTarget) => { setTarget(t); requestAnimationFrame(() => ref.current?.showModal()); };
  const close = () => ref.current?.close();
  const dialog = (
    <dialog ref={ref} className="look-shot" aria-labelledby="look-shot-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <span className="eyebrow">LOOK SHOT</span>
      <h3 id="look-shot-title">{target?.title} 착샷 만들기</h3>
      {target && <ShotForm key={target.title + target.item_ids.join(',')} target={target} onCancel={close}
        onDone={(m, ok) => { if (ok) { close(); announceJobs(); } onDone(m); }} />}
    </dialog>
  );
  return { open, dialog };
}
