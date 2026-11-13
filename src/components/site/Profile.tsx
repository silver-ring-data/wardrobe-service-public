'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MOODS } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { Footer, SiteHeader } from './SiteHeader';
import { getSettings, putSettings } from './settings';
import { THEMES, applyNotes, applyTheme } from './theme';

const AVOID = ['크롭 기장', '미니 기장', '오버핏', '와이드 팬츠', '형광 컬러', '오프숄더'];
type ProfileData = Record<string, string | string[]> & { moods?: string[]; avoid?: string[] };

// 사이즈·취향·테마. Supabase 모드의 주인은 DB(profile)에 저장해 기기끼리 같게, 그 외엔 이 브라우저에 저장
/** account: 아래에 붙는 계정(로그아웃) 칸. 서버에서 잠금 여부를 보고 만든다 */
export function Profile({ account }: { account?: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [moods, setMoods] = useState<string[]>(['로맨틱']);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [theme, setTheme] = useState('natural');
  const [notes, setNotes] = useState(true);
  const [msg, setMsg] = useState('');
  const [store, setStore] = useState<'sync' | 'guest' | 'local'>('local');

  const fill = (p: ProfileData) => {
    for (const el of form.current?.querySelectorAll<HTMLInputElement>('[name]') || []) if (typeof p[el.name] === 'string') el.value = p[el.name] as string;
    if (p.moods) setMoods(p.moods);
    if (p.avoid) setAvoid(p.avoid);
  };

  useEffect(() => {
    document.body.dataset.page = 'profile';
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 저장값 복원 */
    fill(readLS<ProfileData>(KEYS.profile, {}));
    try { setTheme(localStorage.getItem(KEYS.theme) || 'natural'); setNotes(localStorage.getItem(KEYS.notes) !== 'off'); } catch { /* 무시 */ }
    /* eslint-enable react-hooks/set-state-in-effect */
    getSettings().then(s => {
      if (!s) return;
      setStore(s.sync ? 'sync' : s.role === 'guest' ? 'guest' : 'local');
      if (s.data.theme) setTheme(s.data.theme);
      if (typeof s.data.notes === 'boolean') setNotes(s.data.notes);
      if (s.sync && s.data.profile) { fill(s.data.profile as ProfileData); writeLS(KEYS.profile, s.data.profile); }
    });
  }, []);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  const chips = (values: string[], list: string[], set: (v: string[]) => void) => (
    <div className="moods">{values.map(v => <button key={v} type="button" className="mood" aria-pressed={list.includes(v)} onClick={() => toggle(list, set, v)}>{v}</button>)}</div>
  );
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = { ...Object.fromEntries(new FormData(e.currentTarget)), moods, avoid };
    writeLS(KEYS.profile, data);
    try { localStorage.setItem(KEYS.theme, theme); localStorage.setItem(KEYS.notes, notes ? 'on' : 'off'); } catch { /* 무시 */ }
    if (store !== 'sync') return setMsg('내 정보와 화면 테마를 이 브라우저에 저장했어요.');
    setMsg('저장하는 중…');
    putSettings({ profile: data, theme, notes }).then(ok => setMsg(ok ? '내 정보와 화면 테마를 저장했어요. 다른 기기에서도 같아요.' : '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'));
  };

  return <>
    <SiteHeader active="profile" />
    <main className="profile-page">
      <div className="page-head"><div><span className="eyebrow">A FEW THINGS ABOUT YOU</span><h1>Personal notes</h1><p>내 사이즈와 좋아하는 스타일을 남겨두세요.</p></div></div>
      <div className="profile-layout">
        <form ref={form} onSubmit={submit}>
          <section className="form-section">
            <h2>편하게 입는 사이즈</h2><p>알고 있는 정보만 적어도 괜찮아요.</p>
            <div className="form-grid">
              <label className="field">키 · cm<input name="height" type="number" min={80} max={250} placeholder="예: 163" /></label>
              <label className="field">상의 사이즈<select name="top_size" defaultValue=""><option value="">선택 안 함</option>{['XS', 'S', 'M', 'L', 'XL'].map(s => <option key={s}>{s}</option>)}</select></label>
              <label className="field">허리 · inch<input name="waist" type="number" min={15} max={80} step={0.5} placeholder="예: 26" /></label>
              <label className="field">신발 · mm<input name="shoe" type="number" min={150} max={350} step={5} placeholder="예: 225" /></label>
            </div>
            <label className="field">입을 때 신경 쓰는 부분<textarea name="body_note" rows={2} placeholder="예: 어깨가 편한 옷, 허리가 맞는 하의를 선호해요." /></label>
          </section>
          <section className="form-section">
            <h2>좋아하는 분위기</h2><p>지금 내가 입고 싶은 스타일을 골라보세요.</p>
            {chips(MOODS, moods, setMoods)}
            <label className="field">내 말로 표현하면<input name="style_note" placeholder="예: 단정하면서도 여리여리한 느낌" /></label>
            <label className="field">퍼스널 컬러<select name="personal_color" defaultValue="모름">{['모름', '봄 웜', '여름 쿨', '가을 웜', '겨울 쿨'].map(s => <option key={s}>{s}</option>)}</select></label>
          </section>
          <section className="form-section">
            <h2>피하고 싶은 스타일</h2><p>조합 제안에서 이름과 태그로 구분 가능한 항목을 제외해요.</p>
            {chips(AVOID, avoid, setAvoid)}
          </section>
          <section className="form-section">
            <h2>내 부티크의 분위기</h2><p>옷을 돋보이게 하는 차분한 세 가지 공간.</p>
            <div className="swatches">
              {THEMES.map(([key, name, cls]) => (
                <button key={key} type="button" className="theme-choice" aria-pressed={theme === key} onClick={() => { setTheme(key); applyTheme(key); }}>
                  <span className={'swatch ' + cls} style={{ display: 'block' }} /><span className="theme-label">{name}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="form-section">
            <h2>스타일링 룸 메모</h2><p>코디를 크게 볼 때 옷마다 이름을 손글씨로 적어 보여줘요.</p>
            <div className="moods">
              {([[true, '보이기'], [false, '숨기기']] as const).map(([v, label]) => (
                <button key={label} type="button" className="mood" aria-pressed={notes === v} onClick={() => { setNotes(v); applyNotes(v); }}>{label}</button>
              ))}
            </div>
          </section>
          <button className="button primary" type="submit">내 정보 저장</button>
          <p className="prototype-note">
            {store === 'sync' ? '정보는 내 옷장에 저장돼서 폰·PC 어디서 열어도 같아요.' : store === 'guest' ? '구경 모드라 이 브라우저에만 저장돼요.' : '정보는 현재 브라우저에 저장돼요.'}
            {' '}사이즈·퍼스널 컬러를 분석하는 AI는 아직 연결되지 않았어요.
          </p>
        </form>
        <aside className="profile-aside">
          <span className="eyebrow">YOUR OWN POINT OF VIEW</span>
          <p className="serif">A wardrobe that<br />feels like you.</p>
          <p>자주 손이 가는 옷과<br />조금 더 입어보고 싶은 옷.<br />지금의 취향을 천천히 모아보세요.</p>
        </aside>
      </div>
      {account}
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
