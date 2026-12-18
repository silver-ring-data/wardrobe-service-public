// 샘플 옷: 사진을 찍지 않고 바로 옷장에 걸 수 있는 기본 옷 (이슈 #281). 서버와 화면이 같이 쓴다.
// 목록은 scripts/starter-cuts/prepare.ts가 만든다. 사진은 모든 계정이 함께 읽는 자리에 두고, 담을 때 그 계정의 자리로 복사한다.
import list from '@/data/sample-clothes.json';
import type { Item, Seg } from '@/lib/wardrobe';

export type Sample = { key: string; seg: Seg; name: string; attrs: Record<string, string>; bounds: Item['bounds'] };
export const SAMPLES = list as unknown as Sample[];

/** 샘플 옷 사진의 공용 자리 (Storage) */
export const SAMPLE_PREFIX = 'products/samples/';
export const samplePath = (key: string) => `${SAMPLE_PREFIX}${key}.webp`;
/** 담은 샘플 옷의 파일 이름. 이름에 어느 샘플인지 남겨, 이미 담은 옷을 고르기 창에서 알아본다 */
export const sampleFile = (key: string, at: number) => `sample-${key}-${at}.webp`;
/** 옷장의 이 옷이 샘플에서 온 것이면 그 샘플의 key */
export const sampleKeyOf = (image?: string | null) => /\/sample-([a-z-]+)-\d+\.webp$/.exec(image ?? '')?.[1];
