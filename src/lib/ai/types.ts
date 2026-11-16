// 링크 읽기 서버 액션(ai-actions)이 화면에 돌려주는 형태. 화면과 서버가 같이 쓴다.

/** 링크에서 읽은 상품명·대표 사진 */
export type LinkInfo = { name: string; image_url?: string; source_url: string };

export type AiResult<T> = ({ ok: true } & T) | { ok: false; error: string };
