'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { setAiConnection, type AiStatus } from '@/app/ai-job-actions';

/** PC 작업자는 켜져 있으면 15초, 꺼져 있으면 1분마다 확인한다 (앱에서 켜면 1분 안에 일을 시작한다) */
const ONLINE_MS = { on: 2 * 60_000, off: 3 * 60_000 };

const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};

/** PC 작업자가 최근에 확인했는지와 그 설명 */
export function aiPresence(status: AiStatus, now: number): { online: boolean; text: string } {
  const seen = status.worker_seen_at ? new Date(status.worker_seen_at).getTime() : 0;
  const online = !!seen && now > 0 && now - seen < (status.enabled ? ONLINE_MS.on : ONLINE_MS.off);
  const text = !seen ? '작업실 직원들이 아직 출근하지 않았어요. PC에서 npm run auto-register를 실행해 주세요.'
    : !now ? '컨시어지 상태를 확인하는 중…'
      : online ? `직원 응대 중 · ${ago(status.worker_seen_at!, now)} 확인` : `직원 자리 비움 · 마지막 응대 ${ago(status.worker_seen_at!, now)}`;
  return { online, text };
}

/**
 * AI 연결: PC 작업자(컨시어지) 응대 상태와 켜고 끄기.
 * 상품컷 만들기(새 옷 넣기)와 컨시어지 요청이 모두 이 연결을 쓴다. 켜고 끄기는 설정에서만 하고(control), 다른 곳은 상태만 보여 준다.
 */
export function AiConnection({ status, control, onMessage }: { status: AiStatus; control?: boolean; onMessage?: (msg: string) => void }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(status.enabled);
  const [now, setNow] = useState(0);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 현재 시각으로 PC 상태를 계산한다
  useEffect(() => { setNow(Date.now()); }, [status.worker_seen_at]);
  const { online, text } = aiPresence(status, now);

  const toggle = async () => {
    const next = !enabled;
    setEnabled(next);
    const r = await setAiConnection(next);
    if (!r.ok) { setEnabled(!next); onMessage?.(r.error || '바꾸지 못했어요.'); return; }
    onMessage?.(next ? '작업실을 열었어요(OPEN). 상품컷과 의뢰는 다음 확인 때부터 시작해요.' : '작업실을 닫았어요(CLOSED). 하던 일까지만 마치고 쉬어요.');
    router.refresh();
  };

  return (
    <div className="ai-connection">
      <p className="ai-connection-state" data-online={online}>{text}{!control && !status.enabled && ' · 작업실 CLOSED (상단바 전원 버튼으로 열 수 있어요)'}</p>
      {control && status.owner && (
        <button type="button" className="ai-switch" aria-pressed={enabled} onClick={toggle}>
          <span className="ai-switch-track" aria-hidden="true"><span /></span>
          작업실 {enabled ? 'OPEN' : 'CLOSED'}
        </button>
      )}
    </div>
  );
}
