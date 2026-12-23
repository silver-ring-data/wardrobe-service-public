'use client';
import { useEffect, useRef, useState } from 'react';
import { AVOID, MOODS } from '@/lib/wardrobe';
import { BODY_FIELDS } from '@/lib/measures';
import { MEMORY_MODES, STYLISTS, STYLIST_AXES, axisLabel, readMemory, readStylist, sameStylist, type MemoryMode, type Stylist } from '@/lib/stylist';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { Footer } from './SiteHeader';
import { getSettings, putSettings } from './settings';
import Link from 'next/link';
import { PhoneIcon, type PhoneIconName } from './PhoneIcon';

type ProfileData = Record<string, unknown> & { moods?: string[]; avoid?: string[]; stylist?: unknown; consult_memory?: unknown };

/** 내 정보 탭. 주소의 ?tab= 으로 바로 열 수 있다(컨시어지의 「내 정보에서 기본 담당 정하기」 등) */
const TABS = [['size', '사이즈 · 체형'], ['style', '취향'], ['stylist', '담당 스타일리스트'], ['consult', '상담 기록']] as const;
type Tab = typeof TABS[number][0];
const TAB_ICON: Record<Tab, PhoneIconName> = { size: 'person', style: 'heart', stylist: 'bell', consult: 'list' };

// 사이즈·취향·담당 스타일리스트·상담 기록 설정. Supabase 모드의 주인은 DB(profile)에 저장해 기기끼리 같게, 그 외엔 이 브라우저에 저장
export function Profile() {
  const form = useRef<HTMLFormElement>(null);
  const [tab, setTab] = useState<Tab>('size');
  /** 핸드폰: 메뉴에서 한 칸을 열었는지. PC는 늘 탭으로 보인다 */
  const [opened, setOpened] = useState(false);
  const [moods, setMoods] = useState<string[]>(['로맨틱']);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [stylist, setStylist] = useState<Stylist>(STYLISTS[0]);
  const [memory, setMemory] = useState<MemoryMode>('ask');
  const [msg, setMsg] = useState('');
  const [store, setStore] = useState<'sync' | 'guest' | 'local'>('local');

  const fill = (p: ProfileData) => {
    for (const el of form.current?.querySelectorAll<HTMLInputElement>('[name]') || []) if (typeof p[el.name] === 'string') el.value = p[el.name] as string;
    if (p.moods) setMoods(p.moods);
    if (p.avoid) setAvoid(p.avoid);
    setStylist(readStylist(p.stylist));
    setMemory(readMemory(p.consult_memory));
  };

  useEffect(() => {
    document.body.dataset.page = 'profile';
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 저장값 · 주소의 탭 복원 */
    fill(readLS<ProfileData>(KEYS.profile, {}));
    const t = new URLSearchParams(location.search).get('tab');
    if (TABS.some(([k]) => k === t)) { setTab(t as Tab); setOpened(true); }
    /* eslint-enable react-hooks/set-state-in-effect */
    getSettings().then(s => {
      if (!s) return;
      setStore(s.sync ? 'sync' : s.role === 'guest' ? 'guest' : 'local');
      if (s.sync && s.data.profile) { fill(s.data.profile as ProfileData); writeLS(KEYS.profile, s.data.profile); }
    });
  }, []);

  const open = (t: Tab) => { setTab(t); history.replaceState(null, '', `?tab=${t}`); };
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  const chips = (values: string[], list: string[], set: (v: string[]) => void) => (
    <div className="moods">{values.map(v => <button key={v} type="button" className="mood" aria-pressed={list.includes(v)} onClick={() => toggle(list, set, v)}>{v}</button>)}</div>
  );
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // 숨은 탭의 칸도 폼에 남아 있어 한 번에 저장된다
    const data = { ...Object.fromEntries(new FormData(e.currentTarget)), moods, avoid, stylist, consult_memory: memory };
    // 이 화면에 없는 칸(고객 카드의 요즘 관심 · 상담 메모)은 그대로 둔다. 서버도 칸끼리 합쳐 적는다
    writeLS(KEYS.profile, { ...readLS<ProfileData>(KEYS.profile, {}), ...data });
    if (store !== 'sync') return setMsg('아카이브 대신 이 브라우저에 적어 두었어요.');
    setMsg('저장하는 중…');
    putSettings({ profile: data }).then(ok => setMsg(ok ? '내 정보를 저장했어요. 다른 기기에서도 같아요.' : '아카이브에 남기지 못했어요. 잠시 뒤에 다시 눌러 주세요.'));
  };

  return <>
    <main className="profile-page" data-opened={opened || undefined}>
      {/* 핸드폰: 메뉴를 먼저 보이고, 누른 칸만 연다 (phone.css) */}
      <nav className="phone-menu phone-only" aria-label="내 정보">
        <h1>내 정보</h1>
        <ul>
          {TABS.map(([k, label]) => <li key={k}><button type="button" onClick={() => { open(k); setOpened(true); window.scrollTo(0, 0); }}><i><PhoneIcon name={TAB_ICON[k]} /></i>{label}<PhoneIcon name="go" size={16} /></button></li>)}
          <li><Link href="/insights"><i><PhoneIcon name="stats" /></i>옷장 기록<PhoneIcon name="go" size={16} /></Link></li>
          <li><Link href="/settings"><i><PhoneIcon name="palette" /></i>설정<small>분위기 · 작업실 · 로그아웃</small><PhoneIcon name="go" size={16} /></Link></li>
        </ul>
      </nav>
      <header className="phone-head phone-only">
        <button type="button" className="phone-icon" aria-label="뒤로" onClick={() => { setOpened(false); history.replaceState(null, '', location.pathname); }}><PhoneIcon name="back" size={22} /></button>
        <h1>{TABS.find(([k]) => k === tab)![1]}</h1>
      </header>
      <div className="page-head"><div><span className="eyebrow">A FEW THINGS ABOUT YOU</span><h1>Personal notes</h1><p>내 사이즈와 좋아하는 스타일을 남겨두세요.</p></div></div>
      <div className="profile-layout">
        <form ref={form} onSubmit={submit}>
          <nav className="profile-tabs" role="tablist" aria-label="내 정보">
            {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => open(k)}>{label}</button>)}
          </nav>

          <section className="form-section" role="tabpanel" hidden={tab !== 'size'}>
            <h2>편하게 입는 사이즈</h2><p>알고 있는 정보만 적어도 괜찮아요.</p>
            <div className="form-grid">
              <label className="field has-size-art"><img src="/interiors/profile-size-height-v1.webp" alt="" width={160} height={160} />키 · cm<input name="height" type="number" min={80} max={250} placeholder="예: 163" /></label>
              <label className="field">몸무게 · kg<input name="weight" type="number" min={25} max={200} step={0.5} placeholder="예: 52" /></label>
              <label className="field has-size-art"><img src="/interiors/profile-size-top-v1.webp" alt="" width={160} height={160} />상의 사이즈<select name="top_size" defaultValue=""><option value="">선택 안 함</option>{['XS', 'S', 'M', 'L', 'XL'].map(s => <option key={s}>{s}</option>)}</select></label>
              <label className="field has-size-art"><img src="/interiors/profile-size-waist-v1.webp" alt="" width={160} height={160} />허리 · inch<input name="waist" type="number" min={15} max={80} step={0.5} placeholder="예: 26" /></label>
              <label className="field has-size-art"><img src="/interiors/profile-size-shoe-v1.webp" alt="" width={160} height={160} />신발 · mm<input name="shoe" type="number" min={150} max={350} step={5} placeholder="예: 225" /></label>
            </div>
            <label className="field">입을 때 신경 쓰는 부분<textarea name="body_note" rows={2} placeholder="예: 어깨가 편한 옷, 허리가 맞는 하의를 선호해요." /></label>
            {/* 옷 종류별 신체 치수 (이슈 #152, src/lib/measures.ts). 구매 상담이 후보 실측과 견준다 */}
            <h2 className="sub-head">옷 종류별 치수 · cm</h2><p>구매 상담에서 판매자 실측과 견줘 드려요. 아는 것만 적으셔도 돼요.</p>
            <div className="form-grid">
              {BODY_FIELDS.top.map(([k, l]) => <label key={k} className="field">상의 · {l}<input name={k} type="number" min={1} max={300} step={0.5} /></label>)}
              {BODY_FIELDS.bottom.map(([k, l]) => <label key={k} className="field">하의 · {l}<input name={k} type="number" min={1} max={300} step={0.5} /></label>)}
            </div>
          </section>

          <section className="form-section" role="tabpanel" hidden={tab !== 'style'}>
            <h2>좋아하는 분위기</h2><p>지금 내가 입고 싶은 스타일을 골라보세요.</p>
            {chips([...MOODS, ...moods.filter(v => !MOODS.includes(v))], moods, setMoods)}
            <label className="field">내 말로 표현하면<input name="style_note" placeholder="예: 단정하면서도 여리여리한 느낌" /></label>
            <label className="field">퍼스널 컬러<select name="personal_color" defaultValue="모름">{['모름', '봄 웜', '여름 쿨', '가을 웜', '겨울 쿨'].map(s => <option key={s}>{s}</option>)}</select></label>
            <h2 className="sub-head">피하고 싶은 스타일</h2><p>컨시어지가 코디를 고를 때 이런 스타일은 피해요.</p>
            {chips([...AVOID, ...avoid.filter(v => !AVOID.includes(v))], avoid, setAvoid)}
          </section>

          <section className="form-section" role="tabpanel" hidden={tab !== 'stylist'}>
            <h2>기본 담당 스타일리스트</h2><p>새 상담을 열면 이 담당이 맞아요. 상담마다 바꿀 수도 있어요.</p>
            <ul className="profile-stylists">
              {STYLISTS.map(x => (
                <li key={x.key}><button type="button" aria-pressed={sameStylist(x, stylist)} onClick={() => setStylist({ mark: x.mark, tone: x.tone, field: x.field, fit: x.fit, tries: x.tries, budget: x.budget })}>
                  <b>{x.mark}</b><strong>{x.name}</strong>
                </button></li>
              ))}
            </ul>
            <h2 className="sub-head">맞춤</h2><p>담당의 말투와 고르는 기준을 하나씩 바꿀 수 있어요.</p>
            <dl className="profile-axes">
              {STYLIST_AXES.map(([label, opts, key]) => (
                <div key={key}><dt>{label}</dt><dd>{opts.map(o => (
                  <button key={o} type="button" className="mood" aria-pressed={stylist[key] === o} onClick={() => setStylist(s => ({ ...s, [key]: o } as Stylist))}>{axisLabel(key, o)}</button>
                ))}</dd></div>
              ))}
            </dl>
          </section>

          <section className="form-section" role="tabpanel" hidden={tab !== 'consult'}>
            <h2>날씨를 찾을 곳</h2><p>코디 추천을 맡길 때 입을 날의 날씨를 이 지역으로 찾아요. 장소를 따로 적으시면 그곳으로 찾고, 비워 두시면 서울이에요.</p>
            <label className="field profile-region">사는 곳<input name="region" maxLength={40} placeholder="예: 서울 마포구" /></label>
            <h2>상담에서 알게 된 정보</h2><p>상담 중에 말한 치수 · 좋아하는 것 · 피하는 것을 내 정보에 어떻게 적을지 정해요.</p>
            <ul className="profile-stylists">
              {MEMORY_MODES.map(([key, name, note]) => (
                <li key={key}><button type="button" aria-pressed={memory === key} onClick={() => setMemory(key)}>
                  <span className="profile-mode"><strong>{name}</strong><small>{note}</small></span>
                </button></li>
              ))}
            </ul>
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
    </main>
    <Footer />
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
