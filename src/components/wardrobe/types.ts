import type { Item } from '@/lib/wardrobe';

export type Mode = 'boutique' | 'list';
export type ListFilter = { floor: string; seg: string; season: string; tpo: string; mood: string; status: string; sort: string };
export type Nav = { key: string; step: number; prev: Item[]; token: number } | null;

/** 화면 컴포넌트가 공유하는 상태와 동작 */
export type Api = {
  items: Item[];
  visible: Item[];
  floor: number;
  mode: Mode;
  query: string;
  selection: number[];
  mood: string;
  focus: number | null;
  detail: number | null;
  editing: number | null;
  expanded: string | null;
  offset: Record<string, number>;
  bayWidths: Record<number, number[]>;
  listFilter: ListFilter;
  listEdit: boolean;
  picked: Set<number>;
  nav: Nav;
  stage: { w: number; h: number };
  dragging: boolean;
  isSelected: (id: number) => boolean;
  openDetail: (id: number, trigger?: HTMLElement | null) => void;
  closeDetail: () => void;
  toggleSelection: (id: number) => void;
  setExpanded: (key: string | null) => void;
  moveRack: (key: string, step: number, total: number, capacity: number) => void;
  setOffset: (key: string, offset: number) => void;
  setBayWidths: (floor: number, fr: number[] | null, persist: boolean) => void;
  setDragging: (v: boolean) => void;
  setListFilter: (patch: Partial<ListFilter>) => void;
  setListEdit: (v: boolean) => void;
  setPicked: (ids: Set<number>) => void;
  setEditing: (id: number | null) => void;
  removeItems: (ids: number[]) => void;
  restoreItems: (ids: number[]) => void;
  saveEdit: (id: number, patch: { name: string; seg: string; option: string; attrs: Item['attrs'] }) => void;
  exportEdits: () => void;
  changeCount: number;
  dataMode: 'supabase' | 'local';
  /** 구경용 비밀번호로 들어온 경우: 수정·삭제·등록·저장 숨김 */
  readOnly: boolean;
};
