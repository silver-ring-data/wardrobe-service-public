// 옷장 통계 (옷장 기록 /insights · 옷장 점검, 이슈 #138 · #149). 옷 목록과 룩북 룩만으로 계산한다 (AI를 부르지 않는다, docs/adr/0001).
// 화면과 서버가 같이 쓰므로 서버 전용 코드를 두지 않는다.
import { CATS, colorOf, floorOf, SEASONS, type Item } from './wardrobe';
import { COLORS } from './attr-options';
import { BIN_REASONS, binOf, inBin, MISFIT_REASONS, stateOf, type Misfit } from './misfit-options';
import { groupOf, POINT_STYLES, STYLE_GROUPS, styleTilt, type StyleGroupKey, type StyleKey } from './styles';

export type Bar = { key: string; label: string; count: number };
export type Insights = {
  total: number; prepared: number; waiting: number; looks: number;
  /** 룩북에 한 번 이상 들어간 옷의 비율 (0~1, 진열 옷 기준) */
  usedRate: number;
  floors: Bar[];
  categories: Bar[];
  colors: Bar[];
  seasons: Bar[];
  shops: Bar[];
  /** 최근 12개월 달마다 들인 옷 (구매일 기준, 오래된 달부터) */
  months: Bar[];
  /** 구매일이 적힌 옷 수 (달별 그래프가 얼마나 믿을 만한지 함께 적는다) */
  dated: number;
  /** 룩북에 많이 쓰인 옷 (많은 순, 5벌) */
  favorites: { item: Item; count: number }[];
  /** 진열 중인데 룩북에 한 번도 쓰이지 않은 옷 (오래 산 순) */
  unused: Item[];
  /** 스타일 (src/lib/styles.ts의 규칙으로 계산). 비율은 스타일이 잡힌 옷 기준 0~1 */
  style: {
    /** 가진 것: 진열 옷의 묶음별 비율 */
    owned: Record<StyleGroupKey, number>;
    /** 입은 것: 룩북 코디에 든 옷의 묶음별 비율 (코디에 스타일을 매기기 전까지는 옷으로 계산) */
    worn: Record<StyleGroupKey, number>;
    /** 포인트 스타일(레트로 · 에스닉 · 유니크)의 비율 */
    point: { key: StyleKey; owned: number; worn: number }[];
    /** 묶음 안의 세부 스타일 비율 (가진 것) */
    detail: Partial<Record<StyleKey, number>>;
    /** 스타일 단서가 약한 기본템(범용) 수와 스타일이 잡힌 옷 수 */
    basic: number; styled: number;
  };
  /** 계절마다 완성되는 코디 수: (상의 × 하의 + 원피스) × 신발. 계절이 적히지 않은 옷은 따로 센다 */
  outfitsBySeason: { season: string; tops: number; bottoms: number; dresses: number; shoes: number; outfits: number }[];
  undatedSeason: number;
  /**
   * 안 입게 된 이유 (수거함 · 폐기 · 반품 기록, src/lib/misfits.ts, 이슈 #180): 까닭별 건수(한 기록에 여러 까닭이면 각각 센다),
   * 사이즈일 때 맞지 않았던 곳, 상태별 건수
   */
  retired: { reasons: Bar[]; fit: Bar[]; resting: number; discarded: number; returned: number; records: number };
};

const FLOOR_LABEL: Record<number, string> = { 2: '의류', 3: '슈즈 · 백', 4: '패션 소품', 5: '주얼리' };
const tally = (keys: string[]) => keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
const sorted = (m: Map<string, number>, label = (k: string) => k): Bar[] =>
  [...m].map(([key, count]) => ({ key, label: label(key), count })).sort((a, b) => b.count - a.count);

/** 구매일 'YYYY-MM-DD'에서 'YYYY-MM' (없으면 빈 문자열) */
const monthOf = (v: string | null) => (/^\d{4}-\d{2}/.test(v ?? '') ? v!.slice(0, 7) : '');

export function computeInsights(all: Item[], lookItemIds: number[][], records: Misfit[] = [], today = new Date()): Insights {
  const items = all.filter(it => !it.hidden);
  // 수거함에 둔 옷은 「아직 코디에 쓰지 않은 옷」에서 뺀다 (안 입는 까닭을 이미 알고 있다)
  const resting = new Set(records.filter(inBin).map(m => m.clothes_id));
  const shown = items.filter(it => it.prepared);
  const uses = tally(lookItemIds.flat().map(String));
  const useOf = (it: Item) => uses.get(String(it.id)) ?? 0;

  const floors = [2, 3, 4, 5].map(f => ({ key: String(f), label: `${f}F ${FLOOR_LABEL[f]}`, count: items.filter(it => floorOf(it) === f).length }));
  const categories = sorted(tally(items.map(it => it.seg)), k => CATS.find(c => c[0] === k)?.[1] ?? k);
  // 색은 팔레트 순서가 아니라 많은 순. 팔레트에 없는 색(상품명에서 읽은 낱말)은 「기타」로 모은다
  const colors = sorted(tally(items.map(colorOf).map(c => (c ? ((COLORS as readonly string[]).includes(c) ? c : '기타') : '모름'))));
  const seasons = SEASONS.map(s => ({ key: s, label: s, count: items.filter(it => String(it.attrs.season ?? '').includes(s) || String(it.attrs.season ?? '').includes('사계절')).length }));
  // 「첨부 사진」은 예전에 사진으로 가져온 옷의 구매처 자리값이라 구매처로 세지 않는다
  const shops = sorted(tally(items.map(it => it.shop.trim()).filter(s => s && s !== '첨부 사진'))).slice(0, 6);

  const months: Bar[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ key, label: `${d.getMonth() + 1}월`, count: 0 });
  }
  const byMonth = tally(items.map(it => monthOf(it.bought_at)).filter(Boolean));
  for (const m of months) m.count = byMonth.get(m.key) ?? 0;

  // 스타일: 옷마다 기울기를 더해 묶음 · 세부 스타일 비율로 만든다
  const groupKeys = STYLE_GROUPS.map(g => g.key);
  const empty = () => Object.fromEntries(groupKeys.map(k => [k, 0])) as Record<StyleGroupKey, number>;
  const tally2 = (list: Item[]) => {
    const groups = empty(), styles: Partial<Record<StyleKey, number>> = {};
    let basic = 0, styled = 0;
    for (const it of list) {
      const { basic: b, tilt } = styleTilt(it);
      if (b) { basic++; continue; }
      styled++;
      for (const [k, v] of Object.entries(tilt) as [StyleKey, number][]) {
        styles[k] = (styles[k] ?? 0) + v;
        const g = groupOf(k);
        if (g !== 'point') groups[g] += v;
      }
    }
    const norm = <T extends Record<string, number>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, styled ? v / styled : 0])) as T;
    return { groups: norm(groups), styles: norm(styles as Record<string, number>) as Partial<Record<StyleKey, number>>, basic, styled };
  };
  const byId = new Map(items.map(it => [it.id, it]));
  const ownedStyle = tally2(shown);
  const wornStyle = tally2(lookItemIds.flat().map(id => byId.get(id)).filter((x): x is Item => !!x && x.prepared));

  // 계절마다 완성되는 코디 수 (분류 · 계절만으로 계산)
  const seasonsOf = (it: Item) => {
    const v = String(it.attrs.season ?? '');
    return v.includes('사계절') ? SEASONS : SEASONS.filter(s => v.includes(s));
  };
  const outfitsBySeason = SEASONS.map(season => {
    const inSeason = shown.filter(it => seasonsOf(it).includes(season));
    const n = (segs: string[]) => inSeason.filter(it => segs.includes(it.seg)).length;
    const tops = n(['top']), bottoms = n(['bottom']), dresses = n(['dress']), shoes = n(['heels', 'casual']);
    return { season, tops, bottoms, dresses, shoes, outfits: (tops * bottoms + dresses) * shoes };
  });

  return {
    total: items.length, prepared: shown.length, waiting: items.length - shown.length, looks: lookItemIds.length,
    usedRate: shown.length ? shown.filter(it => useOf(it) > 0).length / shown.length : 0,
    floors, categories, colors, seasons, shops, months,
    dated: items.filter(it => monthOf(it.bought_at)).length,
    favorites: shown.filter(it => useOf(it) > 0).sort((a, b) => useOf(b) - useOf(a)).slice(0, 5).map(item => ({ item, count: useOf(item) })),
    unused: shown.filter(it => useOf(it) === 0 && !resting.has(it.id)).sort((a, b) => String(a.bought_at ?? '9').localeCompare(String(b.bought_at ?? '9'))),
    style: {
      owned: ownedStyle.groups, worn: wornStyle.groups, detail: ownedStyle.styles,
      point: POINT_STYLES.map(key => ({ key, owned: ownedStyle.styles[key] ?? 0, worn: wornStyle.styles[key] ?? 0 })),
      basic: ownedStyle.basic, styled: ownedStyle.styled,
    },
    outfitsBySeason,
    undatedSeason: shown.filter(it => ['top', 'bottom', 'dress', 'heels', 'casual'].includes(it.seg) && !seasonsOf(it).length).length,
    retired: {
      reasons: BIN_REASONS.map(r => ({ key: r, label: r, count: records.filter(m => binOf(m).includes(r)).length })).filter(b => b.count).sort((a, b) => b.count - a.count),
      fit: MISFIT_REASONS.map(r => ({ key: r, label: r, count: records.filter(m => m.reasons.includes(r)).length })).filter(b => b.count).sort((a, b) => b.count - a.count),
      resting: records.filter(m => stateOf(m) === 'bin').length, discarded: records.filter(m => stateOf(m) === 'discarded').length,
      returned: records.filter(m => stateOf(m) === 'returned').length, records: records.length,
    },
  };
}

/**
 * 옷장 점검의 목적: 계절(이번 · 다음 계절), 쓰임(출근 · 주말 · 모임), 옷장 전체.
 * 화면(고르는 버튼 · 내 말)과 서버(작업 입력)가 같이 쓴다
 */
export const CHECKUP_FOCUS = ['now', 'next', 'work', 'weekend', 'event', 'all'] as const;
export type CheckupFocus = (typeof CHECKUP_FOCUS)[number];
const USE_LABEL: Partial<Record<CheckupFocus, string>> = { work: '출근 · 일', weekend: '주말 · 나들이', event: '모임 · 행사' };
export const isCheckupFocus = (x: unknown): x is CheckupFocus => (CHECKUP_FOCUS as readonly unknown[]).includes(x);
/** 점검 범위: 계절로 보면 season, 쓰임으로 보면 use, 옷장 전체면 둘 다 빈 글자 */
export function checkupScope(f: CheckupFocus, today = new Date()): { season: string; use: string } {
  return { season: f === 'now' || f === 'next' ? checkupSeason(f, today) : '', use: USE_LABEL[f] ?? '' };
}
/** 고르는 버튼의 이름 (「이번 계절 · 겨울」 「출근 · 일」 「옷장 전체」) */
export function checkupFocusLabel(f: CheckupFocus, today = new Date()): string {
  const { season, use } = checkupScope(f, today);
  return season ? `${f === 'now' ? '이번' : '다음'} 계절 · ${season}` : use || '옷장 전체';
}
/** 골랐을 때의 내 말 */
export function checkupFocusSaid(f: CheckupFocus, today = new Date()): string {
  const { season, use } = checkupScope(f, today);
  return season ? `${f === 'now' ? '이번' : '다음'} 계절(${season}) 옷장을 봐 주세요.` : use ? `${use}에 입을 옷을 봐 주세요.` : '옷장 전체를 봐 주세요.';
}

/** 옷장 점검이 볼 계절: 이번 계절(now) · 다음 계절(next). 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울로 본다 */
export function checkupSeason(which: 'now' | 'next', today = new Date()): string {
  const now = Math.floor(((today.getMonth() + 10) % 12) / 3);
  return SEASONS[(now + (which === 'next' ? 1 : 0)) % 4];
}

/**
 * 옷장 점검 의뢰에 함께 넘기는 옷장 기록 요약 (ai_jobs.input.summary). 작업자가 이 숫자와 옷장 목록을 함께 본다.
 * 옷은 id로만 적는다 (이름 · 분류는 작업자가 옷장 목록에서 찾는다).
 * 수거함에 둔 옷은 unused에서 빠지고(computeInsights에 records를 넘긴다), resting에 안 입는 까닭과 함께 따로 적어 점검에서 권하지 않게 한다
 */
export type CheckupSummary = {
  season: string; looks: number; used_rate: number;
  favorites: { id: number; count: number }[]; unused: number[];
  outfits_by_season: Insights['outfitsBySeason']; categories: { label: string; count: number }[]; colors: { label: string; count: number }[];
  resting: { id: number; why: string[] }[];
};
export function checkupSummary(d: Insights, season: string, records: Misfit[] = []): CheckupSummary {
  const bars = (xs: Bar[], n: number) => xs.slice(0, n).map(({ label, count }) => ({ label, count }));
  return {
    season, looks: d.looks, used_rate: Math.round(d.usedRate * 100) / 100,
    favorites: d.favorites.map(f => ({ id: f.item.id, count: f.count })), unused: d.unused.slice(0, 20).map(it => it.id),
    outfits_by_season: d.outfitsBySeason, categories: bars(d.categories, 10), colors: bars(d.colors, 8),
    resting: records.filter(inBin).slice(0, 30).map(m => ({ id: m.clothes_id as number, why: binOf(m) })),
  };
}
