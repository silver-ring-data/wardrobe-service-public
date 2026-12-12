'use client';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { previewing, setPreview } from './preview';

const never = () => () => undefined;

/** 관리자가 시연용으로 보는 동안 화면 아래에 띄우는 띠. 켜고 끌 때 화면을 새로 열기 때문에 바뀌는 것을 지켜보지 않는다 */
export function PreviewBar() {
  const on = useSyncExternalStore(never, previewing, () => false);
  const login = usePathname()?.startsWith('/login');
  if (!on || login) return null;
  return (
    <div className="preview-bar" role="status">
      <span>시연용으로 보는 중이에요. 공개한 것만 보여요.</span>
      <button type="button" className="button" onClick={() => setPreview(false)}>관리자로 돌아가기</button>
    </div>
  );
}
