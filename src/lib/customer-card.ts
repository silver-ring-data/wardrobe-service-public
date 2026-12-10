import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 고객 카드 (docs/adr/0017): 상담에서 알게 된 치수 · 취향을 내 정보(profile 데이터의 profile)에 적는다.
// 작업자가 답과 함께 profile_changes를 보내면, 내 정보의 consult_memory에 따라 물어볼 상태로 두거나(ask) 바로 적거나(auto) 버린다(off).
// 결과(result.card)에 상태를 남겨 상담 화면이 「적어 둘까요?」 · 「되돌리기」를 보인다.
import { adminClient } from '@/lib/supabase/admin';
import { readMemory } from '@/lib/stylist';
import { MEMO_KEEP, MEMO_MAX, memosOf, today } from '@/lib/card-profile';

export const CARD_KEYS = ['height', 'weight', 'top_size', 'waist', 'shoe', 'moods', 'avoid', 'personal_color', 'interest', 'memos'] as const;
export type CardKey = (typeof CARD_KEYS)[number];
/**
 * 목록 칸(좋아하는 것 · 피하는 것 · 요즘 관심 · 상담 메모)은 더하고(add), 나머지는 바꾼다. from은 바꾸기 전 값 (되돌릴 때 쓴다).
 * 요즘 관심을 더하면 interest_at(적은 날)을 오늘로 바꾸고, 상담 메모는 { text, at } 로 적는다
 */
export type CardChange = { key: CardKey; to: string; add?: boolean; from?: string };
/** ask: 물어보는 중 · applied: 적음 · declined: 적지 않기로 함 · undone: 되돌림 */
export type CardState = { state: 'ask' | 'applied' | 'declined' | 'undone'; changes: CardChange[] };

const LIST: CardKey[] = ['moods', 'avoid', 'interest', 'memos'];
const NUMBER: CardKey[] = ['height', 'weight', 'waist', 'shoe'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const COLORS = ['봄 웜', '여름 쿨', '가을 웜', '겨울 쿨'];

/** 작업자가 보낸 값을 다듬는다. 정해진 칸 · 형식만 남긴다 */
export function cleanProfileChanges(raw: unknown): CardChange[] {
  const out: CardChange[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 8) : []) {
    const o = (x ?? {}) as Record<string, unknown>;
    const key = CARD_KEYS.find(k => k === o.key);
    const to = String(o.to ?? '').trim().slice(0, key === 'memos' ? MEMO_MAX : 30);
    if (!key || !to) continue;
    if (NUMBER.includes(key) && !/^\d{1,3}(\.\d)?$/.test(to)) continue;
    if (key === 'top_size' && !SIZES.includes(to)) continue;
    if (key === 'personal_color' && !COLORS.includes(to)) continue;
    out.push(LIST.includes(key) ? { key, to, add: true } : { key, to });
  }
  return out;
}

async function readProfile() {
  const { data } = await adminClient().from('profile').select('id,data').is('owner', null).limit(1).maybeSingle();
  const row = data as { id: string; data: Record<string, unknown> } | null;
  return { row, profile: ((row?.data?.profile ?? {}) as Record<string, unknown>) };
}

async function writeProfile(row: { id: string; data: Record<string, unknown> } | null, profile: Record<string, unknown>) {
  const data = { ...(row?.data ?? {}), profile }, updated_at = new Date().toISOString();
  const db = adminClient();
  const { error } = row ? await db.from('profile').update({ data, updated_at }).eq('id', row.id) : await db.from('profile').insert({ data, updated_at });
  if (error) throw new Error(archiveMessage('save', '내 정보', error));
}

const listOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

/** 지금 값과 견줘 실제로 바뀌는 것만 남기고 바꾸기 전 값을 붙인다 */
function diff(profile: Record<string, unknown>, changes: CardChange[]): CardChange[] {
  return changes.flatMap(c => {
    if (c.key === 'memos') return memosOf(profile.memos).some(m => m.text === c.to) ? [] : [c];
    if (c.add) return listOf(profile[c.key]).includes(c.to) ? [] : [c];
    const from = String(profile[c.key] ?? '');
    return from === c.to ? [] : [{ ...c, from }];
  });
}

function apply(profile: Record<string, unknown>, changes: CardChange[], undo = false): Record<string, unknown> {
  const next = { ...profile };
  for (const c of changes) {
    if (c.key === 'memos') {
      const left = memosOf(next.memos).filter(m => m.text !== c.to);
      next.memos = undo ? left : [...left, { text: c.to, at: today() }].slice(-MEMO_KEEP);
      continue;
    }
    if (c.key === 'interest' && !undo) next.interest_at = today();
    if (c.add) next[c.key] = undo ? listOf(next[c.key]).filter(v => v !== c.to) : [...listOf(next[c.key]), c.to];
    else next[c.key] = undo ? c.from ?? '' : c.to;
  }
  return next;
}

/**
 * 결과에 붙일 고객 카드. 내 정보 설정이 「적지 않기」거나 바뀌는 것이 없으면 undefined.
 * 「바로 적기」면 여기서 적는다
 */
export async function cardFor(changes: CardChange[]): Promise<CardState | undefined> {
  if (!changes.length) return undefined;
  const { row, profile } = await readProfile();
  const mode = readMemory(profile.consult_memory);
  if (mode === 'off') return undefined;
  const real = diff(profile, changes);
  if (!real.length) return undefined;
  if (mode === 'auto') { await writeProfile(row, apply(profile, real)); return { state: 'applied', changes: real }; }
  return { state: 'ask', changes: real };
}

/** 물어본 카드에 답한다(적기 · 적지 않기), 또는 적은 카드를 되돌린다. 새 상태를 돌려준다 */
export async function settleCard(card: CardState, act: 'accept' | 'decline' | 'undo'): Promise<CardState> {
  if (act === 'decline') return card.state === 'ask' ? { ...card, state: 'declined' } : card;
  const { row, profile } = await readProfile();
  if (act === 'accept' && card.state === 'ask') {
    // 물어보는 사이에 내 정보가 바뀌었을 수 있으니 바꾸기 전 값을 다시 잰다
    const real = diff(profile, card.changes);
    if (real.length) await writeProfile(row, apply(profile, real));
    return { state: 'applied', changes: real.length ? real : card.changes };
  }
  if (act === 'undo' && card.state === 'applied') {
    await writeProfile(row, apply(profile, card.changes, true));
    return { ...card, state: 'undone' };
  }
  return card;
}

/** 내 정보의 날씨용 기본 지역 (없으면 서울) */
export async function homeRegion(): Promise<string> {
  const v = (await readProfile()).profile.region;
  return typeof v === 'string' && v.trim() ? v.trim() : '서울';
}

/** 이 상담 · 내 정보의 담당 스타일리스트 (의뢰에 실어 작업자의 말투 · 기준이 된다) */
export async function defaultStylist(): Promise<unknown> {
  return (await readProfile()).profile.stylist;
}
