// 옷장 판단 서버 액션(ai-actions)이 화면에 돌려주는 형태. 화면과 서버가 같이 쓴다.
import type { Attrs, Seg } from '@/lib/wardrobe';

/** 살까 말까에 넘기는 새 옷 정보 (화면에서 고른 분류·속성) */
export type Analysis = {
  seg: Seg;
  name: string;
  option: string;
  attrs: Attrs;
  /** 링크에서 가져온 상품 이미지 주소 (있을 때만) */
  image_url?: string;
  source_url?: string;
};

/** 링크에서 읽은 상품명·대표 사진 */
export type LinkInfo = { name: string; image_url?: string; source_url: string };

export type Thumb = { id: number; name: string; src?: string };

export type LookSuggestion = { title: string; reason: string; item_ids: number[]; added: number[] };

export type AiResult<T> = ({ ok: true } & T) | { ok: false; error: string };

export type Verdict = 'skip' | 'think' | 'buy';

export type PurchaseJudgement = {
  analysis: Analysis;
  verdict: Verdict;
  headline: string;
  reason: string;
  duplicates: (Thumb & { level: 'same' | 'similar'; why: string[] })[];
  pairing: { total: number; byRole: { label: string; count: number }[]; samples: Thumb[] };
};
