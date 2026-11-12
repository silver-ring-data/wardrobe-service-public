import 'server-only';
import { CATS, MOODS, SEASONS, SUBTYPES, TPOS, validSubtype, type Attrs, type Seg } from '@/lib/wardrobe';
import { ATTR_OPTIONS } from '@/lib/attr-options';
import { generateJson, type Part, type Schema } from './gemini';
import type { Analysis } from './types';

// ① 이해 엔진: 사진·상품 정보 → 옷장 분류와 속성.

const SCHEMA: Schema = {
  type: 'OBJECT',
  properties: {
    seg: { type: 'STRING', enum: CATS.map(c => c[0]) },
    subtype: { type: 'STRING' },
    name: { type: 'STRING', description: '색과 종류가 드러나는 짧은 한국어 이름. 예: 블랙 롱 패딩' },
    color: { type: 'STRING', enum: [...ATTR_OPTIONS.color.values] },
    point: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.point.values] }, description: '포인트 색이 뚜렷할 때만' },
    season: { type: 'ARRAY', items: { type: 'STRING', enum: SEASONS } },
    tpo: { type: 'ARRAY', items: { type: 'STRING', enum: TPOS } },
    mood: { type: 'ARRAY', items: { type: 'STRING', enum: MOODS } },
    material: { type: 'STRING', enum: [...ATTR_OPTIONS.material.values] },
    pattern: { type: 'STRING', enum: [...ATTR_OPTIONS.pattern.values] },
    length: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.length.values] }, description: '의류만' },
    sleeve: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.sleeve.values] }, description: '상의·원피스만' },
    neckline: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.neckline.values] }, description: '상의·원피스만' },
    fit: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.fit.values] }, description: '의류만' },
    sheerness: { ...{ type: 'STRING', enum: [...ATTR_OPTIONS.sheerness.values] }, description: '상의·원피스만. 대부분 없음' },
    detail: { type: 'ARRAY', items: { type: 'STRING', enum: [...ATTR_OPTIONS.detail.values] }, description: '랩·셔링·플리츠 같은 디자인 요소. 없으면 빈 배열' },
    notes: { type: 'STRING', description: '선택지로 표현되지 않는 세부(예: 퀼팅, 골드 버튼)와 사진으로 확인이 어려운 점' },
  },
  required: ['seg', 'subtype', 'name', 'color', 'season', 'tpo', 'mood'],
};

const SYSTEM = [
  '너는 개인 옷장 앱의 상품 분류 담당이다. 사진이나 상품 정보에서 옷 하나(또는 실제 한 세트)를 분류한다.',
  '보이는 것만 적고 추정이 어려운 소재·디테일은 비워 두거나 notes에 확인 필요로 적는다.',
  '각 항목은 주어진 선택지에서만 고르고, 선택지로 표현되지 않는 세부 내용은 notes에 적는다. 청 계열은 연청·중청·진청·흑청으로 적는다.',
  '여름 옷은 계절을 여름만, 가방은 사계절로 넓게 잡는다.',
  '배경, 손, 함께 찍힌 다른 물건은 무시한다. 분위기는 최대 2개.',
  '카테고리(seg)와 소분류(subtype) 후보:',
  ...CATS.map(([key, label]) => `- ${key} (${label}): ${SUBTYPES[key].join(', ')}`),
].join('\n');

type Raw = {
  seg: string; subtype: string; name: string; color: string; point?: string; season: string[]; tpo: string[]; mood: string[];
  material?: string; pattern?: string; length?: string; fit?: string; sleeve?: string; neckline?: string; sheerness?: string; detail?: string[]; notes?: string;
};

/** 선택지에 있는 값만 남긴다 */
const pick = (key: keyof typeof ATTR_OPTIONS, v: unknown) => ((ATTR_OPTIONS[key].values as readonly string[]).includes(String(v)) ? String(v) : '');

const clean = (v: unknown, max = 100) => String(v ?? '').trim().slice(0, max);

/** 사진·글 → 분석 결과. 응답 값은 앱이 쓰는 목록 안의 값만 남긴다 */
export async function analyze(input: { image?: Part; text?: string }): Promise<Analysis> {
  const parts: Part[] = [];
  if (input.image) parts.push(input.image);
  parts.push({ text: input.text ? `상품 정보:\n${input.text}` : '이 사진 속 옷을 분류해 줘.' });
  const raw = await generateJson<Raw>(parts, SCHEMA, { system: SYSTEM });
  const seg = (CATS.some(c => c[0] === raw.seg) ? raw.seg : 'top') as Seg;
  const seasons = SEASONS.filter(s => raw.season?.includes(s));
  const attrs: Attrs = {
    subtype: validSubtype(seg, clean(raw.subtype, 20)),
    color: pick('color', raw.color), point: pick('point', raw.point),
    season: seasons.length === 4 ? '사계절' : seasons.join('·'),
    tpo: TPOS.filter(t => raw.tpo?.includes(t)).join(', '),
    mood: MOODS.filter(m => raw.mood?.includes(m)).slice(0, 2).join(', '),
    material: pick('material', raw.material), pattern: pick('pattern', raw.pattern),
    length: pick('length', raw.length), fit: pick('fit', raw.fit), sleeve: pick('sleeve', raw.sleeve), neckline: pick('neckline', raw.neckline),
    sheerness: pick('sheerness', raw.sheerness),
    detail: (ATTR_OPTIONS.detail.values as readonly string[]).filter(v => raw.detail?.includes(v)).join(', '),
    notes: clean(raw.notes, 300),
  };
  return {
    seg, name: clean(raw.name) || '새 옷', option: attrs.color || '',
    attrs: Object.fromEntries(Object.entries(attrs).filter(([, v]) => v)) as Attrs,
  };
}
