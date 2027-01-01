import type { Item } from '@/lib/wardrobe';
import type { Sort } from '@/lib/item-sort';

/** 목록 보기 방식: 바둑판 카드 · 표 */
export type ListView = 'grid' | 'table';
/** 목록 필터. 정렬 외에는 여러 값을 고를 수 있고, 빈 배열은 전체 */
export type ListFilter = { kind: string[]; floor: string[]; seg: string[]; subtype: string[]; season: string[]; tpo: string[]; mood: string[]; color: string[]; status: string[] };
export const EMPTY_LIST_FILTER: ListFilter = { kind: [], floor: [], seg: [], subtype: [], season: [], tpo: [], mood: [], color: [], status: [] };

/** 화면 컴포넌트가 공유하는 상태와 동작 */
export type Api = {
  items: Item[];
  /** 찜해 둔 옷 (아직 사지 않은 옷, src/lib/holding.ts). 진열 벽에는 「찜」 꼬리표를 달아 함께 걸고, 표 목록에는 나오지 않는다 */
  held: Item[];
  /** 수거함에 있는 옷장 옷의 번호 (src/lib/misfits.ts, 이슈 #180). 진열 벽에 수거함 색 액자로 건다 */
  misfitIds: Set<number>;
  /** 옷 상세의 수거함: 넣는 창을 열기(toBin), 다시 입기 · 폐기 (그 옷이 수거함에 있을 때) */
  toBin: (it: Item) => void;
  /** 컨시어지의 「샘플 옷에서 고르기」를 연다 (빈 층의 안내) */
  addSamples: () => void;
  wearAgain: (id: number) => void;
  discard: (id: number) => void;
  /** 옷장 옷과 찜한 옷에서 찾는다 (Styling room · 상세) */
  find: (id: number) => Item | undefined;
  visible: Item[];
  floor: number;
  query: string;
  /** 옷장 정렬 */
  sort: Sort;
  selection: number[];
  mood: string;
  detail: number | null;
  editing: number | null;
  /** PC: 상세 정보 창이 열려 있는지 (상세 대상은 detail) */
  info: boolean;
  listFilter: ListFilter;
  listEdit: boolean;
  listView: ListView;
  /** 진열 벽에서 보고 있는 면(탭)의 키. 빈 값은 층의 첫 면이다. 바둑판의 소분류 필터가 이 면 안에서 고른다 */
  face: string;
  setFace: (key: string) => void;
  picked: Set<number>;
  isSelected: (id: number) => boolean;
  /** opts.info: 목록처럼 이미 요약이 보이는 곳에서는 상세 정보 창까지 바로 연다 */
  openDetail: (id: number, trigger?: HTMLElement | null, opts?: { info?: boolean }) => void;
  setInfo: (open: boolean) => void;
  closeDetail: () => void;
  toggleSelection: (id: number) => void;
  /** Styling room에 담은 옷을 모두 뺀다 */
  clearSelection: () => void;
  setListFilter: (patch: Partial<ListFilter>) => void;
  setListEdit: (v: boolean) => void;
  setPicked: (ids: Set<number>) => void;
  setEditing: (id: number | null) => void;
  removeItems: (ids: number[]) => void;
  restoreItems: (ids: number[]) => void;
  saveEdit: (id: number, patch: { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Item['attrs'] }) => void;
  exportEdits: () => void;
  changeCount: number;
  dataMode: 'supabase' | 'local';
  /** 구경용 비밀번호로 들어온 경우: 수정·삭제·등록·저장 숨김 */
  readOnly: boolean;
};
