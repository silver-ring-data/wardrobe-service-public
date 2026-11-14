'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { chooseModelFace, requestModelSamples, type ModelFaceView } from '@/app/ai-job-actions';
import type { ModelSamplesResult } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { FACE_STYLES } from '@/lib/look-options';

export const faceLabel = (key: string) => FACE_STYLES.find(f => f.key === key)?.label ?? key;

/** 얼굴 샘플 목록. 기본 얼굴이 아닌 것은 기본으로 정할 수 있다 */
export function SamplesView({ r, current, onChoose }: { r: ModelSamplesResult; current: string | null; onChoose: (image: string, style: string) => void }) {
  return <ul className="face-samples">{r.samples.map(s => (
    <li key={s.image} data-current={current === s.image}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imgUrl(s.image)} alt={faceLabel(s.style) + ' 얼굴 샘플'} loading="lazy" />
      <span>{faceLabel(s.style)}</span>
      {current === s.image ? <small>기본 얼굴</small>
        : <button type="button" className="text-link" onClick={() => onChoose(s.image, s.style)}>기본으로 정하기</button>}
    </li>
  ))}</ul>;
}

/**
 * 매장 모델(설정): 얼굴 있는 AI 모델 착샷에 쓰는 얼굴 보관함.
 * 기본 얼굴을 정하고 샘플을 더 만든다. 착샷마다 쓸 얼굴은 착샷 요청 창에서 고른다.
 */
export function ModelDesk({ face }: { face: ModelFaceView }) {
  const router = useRouter();
  const current = face?.current ?? null, library = face?.library ?? [];
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState('all');
  const [msg, setMsg] = useState('');
  const ask = async () => {
    setBusy(true);
    try {
      const r = await requestModelSamples(style === 'all' ? undefined : [style]);
      const n = style === 'all' ? `${FACE_STYLES.length}종` : `「${faceLabel(style)}」 1장`;
      setMsg(r.ok ? `얼굴 샘플 ${n}을 컨시어지에 부탁했어요. 한 장에 1~2분씩 걸려요.` : r.error);
    } finally { setBusy(false); }
  };
  const choose = async (image: string, style: string) => {
    const r = await chooseModelFace(image, style);
    setMsg(r.ok ? `${faceLabel(style)} 얼굴을 기본 얼굴로 정했어요.` : r.error || '정하지 못했어요.');
    router.refresh();
  };
  return (
    <div className="model-settings">
      <div className="model-desk">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {current ? <img src={current.src} alt="" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
        <div>
          <span className="eyebrow">HOUSE MODEL</span>
          <p>{current ? `기본 얼굴 · ${faceLabel(current.style)}` : '아직 매장 모델 얼굴이 없어요. 샘플을 만들어 하나를 골라 주세요.'}</p>
          <p className="muted">스타일: {FACE_STYLES.map(f => f.label).join(' · ')}</p>
        </div>
        <div className="model-desk-ask">
          <select aria-label="만들 얼굴 스타일" value={style} onChange={e => setStyle(e.target.value)}>
            <option value="all">전체 {FACE_STYLES.length}종</option>
            {FACE_STYLES.map(f => <option key={f.key} value={f.key}>{f.label}만</option>)}
          </select>
          <button type="button" className="button" disabled={busy} onClick={ask}>{busy ? '요청하는 중…' : library.length ? '샘플 더 만들기' : '얼굴 샘플 만들기'}</button>
        </div>
      </div>
      {msg && <p className="ai-status" role="status">{msg}</p>}
      {library.length > 0 && <SamplesView r={{ samples: library.map(f => ({ style: f.style as ModelSamplesResult['samples'][number]['style'], image: f.image })) }} current={current?.image ?? null} onChoose={choose} />}
    </div>
  );
}
