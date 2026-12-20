'use client';
// 지우는 동작 전에 묻는 확인 창. 루트 레이아웃에 하나만 두고, 어디서든 askConfirm()으로 불러 예·아니오를 받는다.
// 다른 창(컨시어지 결과 창 등)이 열려 있어도 그 위에 뜬다(모달은 나중에 연 것이 위에 놓인다).
import { useEffect, useRef, useState } from 'react';

export type ConfirmOptions = {
  title: string;
  /** 무엇이 지워지는지, 되돌릴 수 있는지 */
  body: string;
  /** 확인 버튼 문구 (기본 「삭제」) */
  confirm?: string;
  /** 취소 버튼 문구 (기본 「취소」. 확인 문구에 「취소」가 들어 있으면 헷갈리지 않게 「돌아가기」) */
  cancel?: string;
};
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let show: ((p: Pending) => void) | null = null;

/** 확인 창을 띄우고, 주인이 확인을 누르면 true. 창이 아직 없으면 브라우저 기본 확인 창으로 묻는다 */
export function askConfirm(o: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    if (show) show({ ...o, resolve });
    else resolve(window.confirm(`${o.title}\n${o.body}`));
  });
}

export function ConfirmHost() {
  const ref = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(() => {
    show = p => setPending(prev => { prev?.resolve(false); return p; });
    return () => { show = null; };
  }, []);
  useEffect(() => {
    const d = ref.current;
    if (pending && d && !d.open) d.showModal();
  }, [pending]);
  const finish = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
    if (ref.current?.open) ref.current.close();
  };
  return (
    // Esc나 바깥 닫기는 취소로 본다
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-body" onClose={() => { if (pending) finish(false); }}>
      {pending && <>
        <h2 id="confirm-title">{pending.title}</h2>
        <p id="confirm-body">{pending.body}</p>
        <div className="confirm-actions">
          <button type="button" className="button" autoFocus onClick={() => finish(false)}>{pending.cancel ?? (pending.confirm?.includes('취소') ? '돌아가기' : '취소')}</button>
          <button type="button" className="button danger" onClick={() => finish(true)}>{pending.confirm ?? '삭제'}</button>
        </div>
      </>}
    </dialog>
  );
}
