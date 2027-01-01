'use client';
// 컨시어지 고객 카드 (docs/screens/concierge.md의 「고객 카드」, 이슈 #149).
// 편지지 오른쪽 위 책상에 놓인 종이 두 장이다. 앞 종이(.client-paper)는 요즘 관심 · 선호 · 비선호 세 줄이고,
// 그 뒤에 깔린 메모지(.client-memos, 상담 메모: 주인이 직접 한 말)는 오른쪽 · 아래 가장자리만 보이다가, 누르면 아래로 미끄러져 나온다. 적은 날은 저장만 하고 보이지 않는다
// (오래전에 적은 취향도 지금과 같을 수 있어 날짜로 최신인지 가리지 않는다, 2026-12-10 주인 결정).
// 통계(가진 옷 스타일 · 계절별 수)는 싣지 않는다: 예전에 많이 산 것이 지금 원하는 것과 다를 수 있어, 옷장 기록(/insights)에서 따로 본다.
// 치수는 내 정보에만 둔다. 고치기는 ⋯ 메뉴의 「바로 고치기」나 대화창의 「고객 카드」 버튼(edit)으로 연다.
import { useEffect, useRef, useState } from 'react';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { loadCard, saveCard } from '@/app/settings-actions';
import { AVOID, MOODS } from '@/lib/wardrobe';
import { josa } from '@/lib/josa';
import { CHIP_KEEP, CHIP_MAX, MEMO_MAX, cardOf, today, type CardProfile } from '@/lib/card-profile';
import { askConfirm } from './ConfirmDialog';

const EMPTY = '아직 듣지 못했어요';
/** 칸: [키, 이름, 고르기 칸, 직접 적기 예시] */
const ROWS = [['interest', '요즘 관심사', [], '예: 정장룩'], ['moods', '좋아하는 것', MOODS, '예: 초록'], ['avoid', '피하고 싶은 것', AVOID, '예: 핑크']] as const;
type ChipKey = (typeof ROWS)[number][0];
/** 요약 줄 앞 표시: 선호 ○ · 비선호 ✕. 이름 글자는 화면에 적지 않는다(읽기 도구에만). 글자색도 칸마다 다르다(letters.css의 .client-summary) */
const MARK: Partial<Record<ChipKey, string>> = { moods: '○', avoid: '✕' };

/** sync: DB에 고칠 수 있음(주인) · guest: 보기만 · local: 이 브라우저에 적음 · demo: 예시 화면(저장하지 않음) */
type Store = 'sync' | 'guest' | 'local' | 'demo';

/** 고객 카드 값: 로컬 모드는 브라우저에 저장된 내 정보, Supabase 모드는 DB 값(구경용도 본다). demo가 있으면 그 값만 쓴다 */
function useCard(demo?: CardProfile) {
  const [card, setCard] = useState<CardProfile>(demo ?? cardOf({}));
  const [store, setStore] = useState<Store>(demo ? 'demo' : 'local');
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 저장값을 읽는다 */
    if (demo) { setCard(demo); setStore('demo'); return; }
    setCard(cardOf(readLS<Record<string, unknown>>(KEYS.profile, {})));
    /* eslint-enable react-hooks/set-state-in-effect */
    loadCard().then(r => { if (r) { setCard(r.card); setStore(r.sync ? 'sync' : 'guest'); } }).catch(() => undefined);
  }, [demo]);
  return { card, setCard, store };
}

export function ClientCard({ demo, readOnly, edit, onEdit }: { demo?: CardProfile; readOnly: boolean; edit: boolean; onEdit: (on: boolean) => void }) {
  const { card, setCard, store } = useCard(demo);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CardProfile>(card);
  const [msg, setMsg] = useState('');
  const paper = useRef<HTMLDivElement>(null);
  // 카드 오른쪽 위 ⋯ 메뉴. 메뉴 밖을 누르면 닫는다
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);
  // 고치기를 열면 지금 값으로 시작하고, 카드가 보이게 한다
  useEffect(() => {
    if (!edit) return;
    /* eslint-disable react-hooks/set-state-in-effect -- 고치기를 여는 순간의 값을 옮긴다 */
    setDraft(card); setMsg('');
    /* eslint-enable react-hooks/set-state-in-effect */
    paper.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [edit]); // eslint-disable-line react-hooks/exhaustive-deps

  const canEdit = !readOnly && store !== 'guest';
  const save = async () => {
    const next = cardOf(draft as unknown as Record<string, unknown>);
    if (next.interest.join('\n') !== card.interest.join('\n')) next.interest_at = next.interest.length ? today() : '';
    if (store === 'demo') { setCard(next); return onEdit(false); }
    if (store === 'local') { writeLS(KEYS.profile, { ...readLS<Record<string, unknown>>(KEYS.profile, {}), ...next }); setCard(next); return onEdit(false); }
    setMsg('적는 중…');
    const r = await saveCard(next).catch(() => ({ ok: false, card: undefined, error: undefined }));
    if (!r.ok || !r.card) return setMsg(r.error ?? '아카이브에 남기지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
    writeLS(KEYS.profile, { ...readLS<Record<string, unknown>>(KEYS.profile, {}), ...r.card });
    setCard(r.card); onEdit(false);
  };

  return (
    <div ref={paper} className="client-desk" data-open={(open && !edit) || undefined} data-edit={edit || undefined}>
      {/* 앞 종이: 고객 카드 요약. 누르면 뒤에 있던 상담 메모 종이가 아래로 미끄러져 나온다 */}
      <section className="client-paper" aria-label="고객 카드">
        {/* 요약 머리 안의 메뉴. 메뉴를 눌러도 메모 종이가 열리거나 닫히지 않는다 */}
        <span ref={menuRef} className="client-menu">
          <button type="button" className="row-more" aria-label="고객 카드 메뉴" aria-expanded={menu} onClick={() => setMenu(v => !v)}>⋯</button>
          {menu && <span className="row-pop" role="menu">
            {canEdit && !edit && <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(true); }}>바로 고치기</button>}
            <a role="menuitem" href="/profile?tab=style">{canEdit ? '내 정보에서 고치기' : '내 정보에서 보기'}</a>
          </span>}
        </span>
        {edit ? <>
          <b className="client-title">고객 카드</b>
          <CardEditor draft={draft} setDraft={setDraft} canEdit={canEdit} msg={msg} onCancel={() => onEdit(false)} onSave={() => void save()} />
        </> : <button type="button" className="client-face" aria-expanded={open} aria-controls="client-memos" onClick={() => setOpen(v => !v)}>
          <b className="client-title">고객 카드</b>
          <span className="client-summary">
            {ROWS.map(([k, label]) => (
              <span key={k} data-row={k}>{MARK[k] ? <em title={label}><i aria-hidden="true">{MARK[k]}</i><span className="sr-only">{label}</span></em> : <em>{label}</em>}<span>{card[k].length ? card[k].join(' · ') : EMPTY}</span></span>
            ))}
          </span>
        </button>}
      </section>
      {/* 뒤 종이: 상담 메모. 닫혀 있으면 앞 종이 뒤에 깔려 오른쪽 · 아래 가장자리만 보이고, 그곳을 눌러도 나온다 */}
      {!edit && <section id="client-memos" className="client-memos" aria-label="상담 메모" aria-hidden={!open} onClick={() => { if (!open) setOpen(true); }}>
        <h3>상담 메모</h3>
        {card.memos.length
          ? <ul>{[...card.memos].reverse().map((m, i) => <li key={i}><p>{m.text}</p></li>)}</ul>
          : <p className="client-empty">상담 중에 하신 말씀 가운데 기억해 둘 것을 적어 둘게요.</p>}
      </section>}
    </div>
  );
}

/** 고치기: 칸마다 고르기 칸 + 직접 적기, 상담 메모 더하기 · 지우기. 저장을 눌러야 적는다 */
function CardEditor({ draft, setDraft, canEdit, msg, onCancel, onSave }: {
  draft: CardProfile; setDraft: (f: (d: CardProfile) => CardProfile) => void; canEdit: boolean; msg: string; onCancel: () => void; onSave: () => void;
}) {
  const [typed, setTyped] = useState<Record<ChipKey | 'memo', string>>({ interest: '', moods: '', avoid: '', memo: '' });
  const toggle = (k: ChipKey, v: string) => setDraft(d => ({ ...d, [k]: d[k].includes(v) ? d[k].filter(x => x !== v) : [...d[k], v].slice(0, CHIP_KEEP) }));
  const add = (k: ChipKey) => {
    const v = typed[k].trim().slice(0, CHIP_MAX);
    if (v && !draft[k].includes(v)) toggle(k, v);
    setTyped(t => ({ ...t, [k]: '' }));
  };
  const addMemo = () => {
    const v = typed.memo.trim().slice(0, MEMO_MAX);
    if (v) setDraft(d => ({ ...d, memos: [...d.memos, { text: v, at: today() }] }));
    setTyped(t => ({ ...t, memo: '' }));
  };
  const dropMemo = async (i: number) => {
    if (await askConfirm({ title: '상담 메모를 지울까요?', body: `「${draft.memos[i].text}」${josa(draft.memos[i].text, '을/를')} 지워요. 저장하면 되돌릴 수 없어요.`, confirm: '지우기' }))
      setDraft(d => ({ ...d, memos: d.memos.filter((_, j) => j !== i) }));
  };
  const enter = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); f(); } };
  if (!canEdit) return <p className="client-empty">구경 모드에서는 고객 카드를 보기만 하실 수 있어요.</p>;
  return (
    <div className="client-edit">
      {ROWS.map(([k, label, picks, hint]) => (
        <fieldset key={k}>
          <legend>{label}</legend>
          {(picks.length > 0 || draft[k].length > 0) && <div className="moods">{[...picks, ...draft[k].filter(v => !(picks as readonly string[]).includes(v))].map(v => (
            <button key={v} type="button" className="mood" aria-pressed={draft[k].includes(v)} onClick={() => toggle(k, v)}>{v}</button>
          ))}</div>}
          <input value={typed[k]} maxLength={CHIP_MAX} placeholder={`직접 적기 · ${hint}`} aria-label={`${label} 직접 적기`}
            onChange={e => setTyped(t => ({ ...t, [k]: e.target.value }))} onKeyDown={enter(() => add(k))} onBlur={() => add(k)} />
        </fieldset>
      ))}
      <fieldset>
        <legend>상담 메모</legend>
        {draft.memos.length > 0 && <ul className="client-memo-edit">{draft.memos.map((m, i) => (
          <li key={i}><span>{m.text}</span><button type="button" className="quiet" aria-label="이 메모 지우기" onClick={() => void dropMemo(i)}>×</button></li>
        ))}</ul>}
        <input value={typed.memo} maxLength={MEMO_MAX} placeholder="기억해 둘 말 (예: 회사에 셔츠를 자주 입어요)" aria-label="상담 메모 더하기"
          onChange={e => setTyped(t => ({ ...t, memo: e.target.value }))} onKeyDown={enter(addMemo)} onBlur={addMemo} />
      </fieldset>
      <p className="client-edit-actions">
        {msg && <small role="status">{msg}</small>}
        <button type="button" className="quiet" onClick={onCancel}>취소</button>
        <button type="button" className="strong" onClick={onSave}>저장</button>
      </p>
    </div>
  );
}
