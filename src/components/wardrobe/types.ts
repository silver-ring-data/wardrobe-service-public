import type { Item } from '@/lib/wardrobe';
import type { BoutiqueFilter } from '@/lib/item-filter';

export type Mode = 'boutique' | 'list';
/** 목록 보기 방식: 바둑판 카드 · 표 */
export type ListView = 'grid' | 'table';
/** 목록 필터. 정렬 외에는 여러 값을 고를 수 있고, 빈 배열은 전체 */
export type ListFilter = { floor: string[]; seg: string[]; subtype: string[]; season: string[]; tpo: string[]; mood: string[]; status: string[]; sort: string };
export const EMPTY_LIST_FILTER: ListFilter = { floor: [], seg: [], subtype: [], season: [], tpo: [], mood: [], status: [], sort: 'recent' };

/** 화면 컴포넌트가 공유하는 상태와 동작 */
export type Api = {
  items: Item[];
  visible: Item[];
  floor: number;
  mode: Mode;
  query: string;
  /** 진열 필터 (소분류·계절·용도·분위기·색 계열) */
  boutiqueFilter: BoutiqueFilter;
  /** 진열 보기의 정렬 (shelf = 지금 진열 순서 그대로) */
  shelfSort: string;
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
