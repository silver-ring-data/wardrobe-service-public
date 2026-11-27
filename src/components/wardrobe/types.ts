import type { Item } from '@/lib/wardrobe';
import type { BoutiqueFilter } from '@/lib/item-filter';
import type { Sort } from '@/lib/item-sort';

export type Mode = 'boutique' | 'list';
/** 목록 보기 방식: 바둑판 카드 · 표 */
export type ListView = 'grid' | 'table';
/** 목록 필터. 정렬 외에는 여러 값을 고를 수 있고, 빈 배열은 전체 */
export type ListFilter = { floor: string[]; seg: string[]; subtype: string[]; season: string[]; tpo: string[]; mood: string[]; status: string[] };
export const EMPTY_LIST_FILTER: ListFilter = { floor: [], seg: [], subtype: [], season: [], tpo: [], mood: [], status: [] };

/** 화면 컴포넌트가 공유하는 상태와 동작 */
export type Api = {
  items: Item[];
  /** Hold에 둔 고민 중인 옷 (아직 사지 않은 옷, src/lib/holding.ts). 진열 · 목록에는 나오지 않는다 */
  held: Item[];
  /** 받아 보니 맞지 않은 옷을 기록하는 창을 연다 (이슈 #160, 옷장 옷의 상세에서) */
  reportMisfit: (it: Item) => void;
  /** 옷장 옷과 Hold 옷에서 찾는다 (Styling room · 상세) */
  find: (id: number) => Item | undefined;
  visible: Item[];
  floor: number;
  mode: Mode;
  query: string;
  /** 진열 필터 (소분류·계절·용도·분위기·색 계열) */
  boutiqueFilter: BoutiqueFilter;
  /** 옷장 정렬 (진열·목록 공통) */
  sort: Sort;
  selection: number[];
  mood: string;
  detail: number | null;
  editing: number | null;
  /** PC: 상세 정보 창이 열려 있는지 (상세 대상은 detail) */
  info: boolean;
  expanded: string | null;
  offset: Record<string, number>;
  listFilter: ListFilter;
  listEdit: boolean;
  listView: ListView;
  picked: Set<number>;
  stage: { w: number; h: number };
  isSelected: (id: number) => boolean;
  /** opts.info: 목록처럼 이미 요약이 보이는 곳에서는 상세 정보 창까지 바로 연다 */
  openDetail: (id: number, trigger?: HTMLElement | null, opts?: { info?: boolean }) => void;
  setInfo: (open: boolean) => void;
  closeDetail: () => void;
  toggleSelection: (id: number) => void;
  /** Styling room에 담은 옷을 모두 뺀다 */
  clearSelection: () => void;
  setExpanded: (key: string | null) => void;
  moveRack: (key: string, step: number, total: number, capacity: number) => void;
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
