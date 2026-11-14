'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { KEYS } from '@/components/wardrobe/storage';
import { getSettings, putSettings } from './settings';
import { THEMES, applyNotes, applyTheme } from './theme';
import { Footer, SiteHeader } from './SiteHeader';

/** 설정: 부티크 분위기(테마)·스타일링 룸 메모·계정. 고르면 바로 저장한다 */
export function SettingsView({ ai, account }: { ai?: ReactNode; account?: ReactNode }) {
  const [theme, setTheme] = useState('natural');
  const [notes, setNotes] = useState(true);
  const [sync, setSync] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    document.body.dataset.page = 'settings';
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 저장값 복원 */
    try { setTheme(localStorage.getItem(KEYS.theme) || 'natural'); setNotes(localStorage.getItem(KEYS.notes) !== 'off'); } catch { /* 무시 */ }
    /* eslint-enable react-hooks/set-state-in-effect */
    getSettings().then(s => {
      if (!s) return;
      setSync(s.sync);
      if (s.data.theme) setTheme(s.data.theme);
      if (typeof s.data.notes === 'boolean') setNotes(s.data.notes);
    });
  }, []);

  const save = (patch: { theme?: string; notes?: boolean }) => {
    try {
      if (patch.theme) localStorage.setItem(KEYS.theme, patch.theme);
      if (typeof patch.notes === 'boolean') localStorage.setItem(KEYS.notes, patch.notes ? 'on' : 'off');
    } catch { /* 무시 */ }
    if (!sync) return setMsg('이 브라우저에 저장했어요.');
    putSettings(patch).then(ok => setMsg(ok ? '저장했어요. 다른 기기에서도 같아요.' : '저장하지 못했어요. 잠시 뒤 다시 골라 주세요.'));
  };
  const pickTheme = (key: string) => { setTheme(key); applyTheme(key); save({ theme: key }); };
  const pickNotes = (v: boolean) => { setNotes(v); applyNotes(v); save({ notes: v }); };

  return <>
    <SiteHeader active="settings" />
    <main className="profile-page settings-page">
      <div className="page-head"><div><span className="eyebrow">SETTINGS</span><h1>Settings</h1><p>옷장 화면을 내 취향대로 맞춰요. 고르면 바로 저장돼요.</p></div></div>
      <section className="form-section">
        <h2>내 부티크의 분위기</h2><p>옷을 돋보이게 하는 차분한 세 가지 공간.</p>
        <div className="swatches">
          {THEMES.map(([key, name, cls]) => (
            <button key={key} type="button" className="theme-choice" aria-pressed={theme === key} onClick={() => pickTheme(key)}>
              <span className={'swatch ' + cls} style={{ display: 'block' }} /><span className="theme-label">{name}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="form-section">
        <h2>스타일링 룸 메모</h2><p>코디를 크게 볼 때 옷마다 이름을 손글씨로 적어 보여줘요.</p>
        <div className="moods">
          {([[true, '보이기'], [false, '숨기기']] as const).map(([v, label]) => (
            <button key={label} type="button" className="mood" aria-pressed={notes === v} onClick={() => pickNotes(v)}>{label}</button>
          ))}
        </div>
      </section>
      {ai}
      {account}
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
