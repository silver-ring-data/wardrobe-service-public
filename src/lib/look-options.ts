// 착용컷 선택지 (모델·얼굴 스타일·헤어·배경·시간대). 화면·서버·PC 작업자가 함께 쓰므로 서버 전용 모듈을 불러오지 않는다.
// 결정 기록: GitHub 이슈 #4
import { accGroupOf, type Item } from './wardrobe';

/** 모델의 얼굴. key는 input.model 값 그대로다(예전 「모델 종류」). 체형은 BODIES로 따로 고른다 (2026-12-18 주인) */
export const LOOK_MODELS = [
  { key: 'face', label: '가상 모델' },
  { key: 'faceless', label: '얼굴 안 보이게' },
  { key: 'mannequin', label: '매장 마네킹' },
  { key: 'me', label: '내 얼굴', disabled: true },
] as const;
export type LookModel = (typeof LOOK_MODELS)[number]['key'];
export const isLookModel = (v: string): v is LookModel => LOOK_MODELS.some(m => m.key === v && !('disabled' in m));
/** 모델의 체형. 내 체형은 내 정보의 키 · 사이즈 · 체형 메모를 쓰고, 마네킹은 늘 표준 체형이다. 내 체형이 기본이라 input.body에는 standard만 담는다 */
export const BODIES = [
  { key: 'me', label: '내 체형' },
  { key: 'standard', label: '표준 체형' },
] as const;
export type Body = (typeof BODIES)[number]['key'];
export const isBody = (v: string): v is Body => BODIES.some(b => b.key === v);

/** 매장 모델 얼굴 스타일. vibe는 분위기 설명에만 쓰고 샘플에 그 옷을 입히지 않는다 */
export const FACE_STYLES = [
  { key: 'pure', label: '청순', face: '맑은 피부, 차분하고 부드러운 눈매, 은은한 미소', vibe: '하늘하늘한 원피스가 어울리는 분위기' },
  { key: 'cute', label: '귀염', face: '부드럽고 둥근 얼굴선, 조금 큰 동그란 눈, 눈 사이가 살짝 먼 편, 짧은 중안부(눈 아래부터 윗입술까지), 통통한 볼, 성인 여성의 사랑스러운 표정', vibe: '테니스 스커트와 리본이 어울리는 분위기' },
  { key: 'lively', label: '발랄', face: '활짝 웃는 표정, 햇볕을 받은 건강한 혈색, 생기 있는 눈빛', vibe: '멜빵·데님·스니커즈, 오버핏 맨투맨과 와이드 팬츠 같은 스트리트 캐주얼이 어울리는 분위기' },
  { key: 'chic', label: '시크', face: '또렷한 이목구비, 곧은 눈썹, 절제된 표정', vibe: '테일러드 재킷과 정장이 어울리는 분위기' },
  { key: 'sexy', label: '섹시', face: '살짝 올라간 눈꼬리, 여유 있고 깊은 눈빛, 도톰하고 볼륨 있는 입술, 자연스럽고 따뜻한 피부 톤, 성숙한 인상 (얼굴 분위기로만 표현)', vibe: '리조트웨어가 어울리는 분위기' },
  { key: 'elegant', label: '우아', face: '단정하고 성숙한 인상, 고운 얼굴선, 차분한 미소', vibe: '한복이 어울리는 분위기' },
] as const;
export type FaceStyle = (typeof FACE_STYLES)[number]['key'];

export const HAIRS = [
  { key: 'auto', label: '자동 (헤어 소품에 맞춤)' },
  { key: 'straight', label: '긴 생머리', prompt: '어깨 아래로 내려오는 긴 생머리를 자연스럽게 풀어 내림' },
  { key: 'wave', label: '웨이브', prompt: '어깨 아래 길이의 부드러운 웨이브' },
  { key: 'bob', label: '단발', prompt: '턱선 길이의 단발' },
  { key: 'half', label: '반묶음', prompt: '윗머리만 뒤로 모아 묶은 반묶음, 아랫머리는 풀어 내림' },
  { key: 'ponytail', label: '포니테일', prompt: '뒤통수 중간 높이로 묶은 포니테일' },
  { key: 'updo', label: '하이번', prompt: '정수리 가까이 높게 모아 둥글게 묶은 하이번' },
  { key: 'lowbun', label: '로우번', prompt: '목덜미 가까이 낮게 모아 둥글게 묶은 로우번' },
  { key: 'braids', label: '양갈래 땋기', prompt: '앞가르마를 타고 양쪽으로 땋아 내린 머리' },
] as const;
export type Hair = (typeof HAIRS)[number]['key'];
export const isHair = (v: string): v is Hair => HAIRS.some(h => h.key === v);
/** 앞머리. 자동이면 담지 않고 작업자가 헤어에 맞춘다. yes는 「있음」 하나이던 때의 값을 풀뱅으로 이어 쓴다 (2026-12-18 주인) */
export const BANGS = [
  { key: 'auto', label: '자동' },
  { key: 'yes', label: '풀뱅', prompt: '숱이 많고 빽빽한 풀뱅 앞머리가 눈썹 길이로 이마를 완전히 덮는다. 머리카락 사이로 이마가 비치지 않고, 가닥가닥 갈라지거나 가운데가 벌어지지 않는다. 시스루 앞머리가 아니다' },
  { key: 'soft', label: '소프트뱅', prompt: '풀뱅과 시스루의 중간인 부드럽고 가벼운 소프트뱅 앞머리가 눈썹에 살짝 닿는 길이로 내려온다. 정수리 쪽이 아니라 이마 선 가까이에서 시작하고 폭은 양 눈썹 사이를 조금 넘는 정도다. 숱은 보통이고 결이 가벼우며, 끝은 자로 자른 듯한 일자가 아니라 부드럽게 흐르고 양옆은 가운데보다 조금 길다. 가닥 사이로 이마가 아주 조금만 보인다' },
  { key: 'seethrough', label: '시스루', prompt: '숱이 적고 가벼운 시스루 앞머리가 눈썹 길이로 내려온다. 가는 가닥 사이로 이마가 은은하게 비친다. 이마를 빽빽하게 덮지 않는다' },
  { key: 'swept', label: '사이드뱅', prompt: '옆가르마에서 시작한 앞머리를 한쪽으로 넘긴 사이드뱅. 이마를 비스듬히 지나 반대쪽 눈썹 끝으로 흐르며, 뿌리에 볼륨이 있고 끝은 부드럽게 옆머리로 이어진다. 이마 한쪽은 드러난다' },
  { key: 'perilla', label: '깻잎머리', prompt: '2000년대 초 한국에서 유행한 깻잎머리. 깊은 옆가르마에서 앞머리를 한쪽으로 넓게 넘겨, 볼륨 없이 이마에 납작하고 매끈하게 붙여 비스듬히 덮고 귀 쪽으로 넘긴다. 머리핀은 입힐 것에 있을 때만 꽂는다' },
  { key: 'no', label: '없음', prompt: '앞머리 없이 이마를 드러낸다' },
] as const;
export type Bangs = (typeof BANGS)[number]['key'];
export const isBangs = (v: string): v is Bangs => BANGS.some(b => b.key === v);
/** 옆머리(얼굴 옆 머리 모양). 자동이면 담지 않고 작업자가 헤어에 맞춘다 (2026-12-18 주인) */
export const SIDES = [
  { key: 'auto', label: '자동' },
  { key: 'hime', label: '히메컷', prompt: '얼굴 양옆에 턱선 길이로 짧게 자른 옆머리 다발이 하나씩 뚜렷하게 보이는 히메컷. 다발은 머리카락 가운데 맨 앞 층에 있어 광대와 볼을 살짝 덮으며 곧게 떨어지고, 끝은 자로 자른 듯 일자다. 손가락 두세 개 폭으로 숱이 있고, 잘린 끝이 턱 옆에서 또렷이 보인다. 앞머리와 뒷머리 어느 쪽과도 이어지지 않는다. 다발이 긴 머리에 덮이거나, 이어져 흘러내리거나, 귀 뒤로 넘어가면 히메컷이 아니다',
    back: '뒷머리는 귀 뒤에서 시작해 양쪽 모두 어깨 뒤로 넘긴다. 가슴 앞이나 볼 옆으로 내려오는 긴 가닥을 두지 않아, 옆머리 다발의 잘린 끝 아래로 목과 옷깃이 보인다. 웨이브는 뒷머리에만 넣고 옆머리 다발은 곧게 둔다' },
  { key: 'layer', label: '얼굴선 레이어', prompt: '광대에서 턱선을 따라 층을 낸 옆머리가 얼굴선을 부드럽게 감싼다' },
  { key: 'wisp', label: '잔머리', prompt: '귀 앞으로 가는 잔머리 몇 가닥을 자연스럽게 내린다' },
  { key: 'tuck', label: '귀 뒤로 넘김', prompt: '옆머리를 귀 뒤로 넘겨 귀와 얼굴선이 드러난다' },
] as const;
export type Side = (typeof SIDES)[number]['key'];
export const isSide = (v: string): v is Side => SIDES.some(s => s.key === v);
/**
 * 착용컷의 머리 모양을 앞에서 뒤로 차례대로 적은 줄 (앞머리 → 옆머리 → 뒷머리). 헤어를 먼저 적으면 긴 뒷머리가 앞으로 흘러내려
 * 히메컷 같은 옆머리를 덮었다 (2026-12-22 주인). hair는 자동을 이미 푼 키다
 */
export function hairLines(o: { hair?: string; bangs?: string; side?: string }): string[] {
  const promptOf = (x?: object) => (x && 'prompt' in x ? String(x.prompt) : '');
  const side = SIDES.find(x => x.key === o.side);
  const front = [['앞머리', promptOf(BANGS.find(x => x.key === o.bangs))], ['옆머리', promptOf(side)]].filter(([, v]) => v);
  const back = [promptOf(HAIRS.find(x => x.key === o.hair)), side && 'back' in side ? side.back : front.length ? '앞머리와 옆머리를 덮지 않는다' : ''].filter(Boolean).join('. ');
  return [...front, ...(back ? [[front.length ? '뒷머리' : '헤어', back]] : [])].map(([k, v], i) => (front.length ? `${i + 1}) ${k}: ${v}.` : `${k}: ${v}.`));
}

/** 표정. 자동이면 담지 않고 얼굴 참고 이미지의 표정을 따른다. 얼굴이 보이는 가상 모델에만 쓴다 (이슈 #447) */
export const EXPRESSIONS = [
  { key: 'auto', label: '자동' },
  { key: 'smile', label: '은은한 미소', prompt: '입을 다물고 입꼬리만 살짝 올린 은은한 미소' },
  { key: 'bright', label: '활짝 웃음', prompt: '윗니가 보이게 활짝 웃는 밝은 표정. 눈도 함께 웃는다' },
  { key: 'neutral', label: '무표정', prompt: '웃지 않고 입꼬리와 눈매에 힘을 뺀 차분한 무표정. 화나거나 슬퍼 보이지 않게' },
] as const;
export type Expression = (typeof EXPRESSIONS)[number]['key'];
export const isExpression = (v: string): v is Expression => EXPRESSIONS.some(e => e.key === v);

/** 착용컷 배경. 기본은 룩북 톤의 스튜디오. custom이면 요청할 때 적은 문장을 쓴다 */
export const BACKGROUNDS = [
  { key: 'studio', label: '아이보리 스튜디오', prompt: '따뜻한 아이보리 스튜디오 배경, 부드러운 조명' },
  { key: 'boutique', label: '부티크 매장', prompt: '나무 진열장과 따뜻한 조명이 있는 부티크 매장 안. 배경은 흐릿하게' },
  { key: 'cafe', label: '카페', prompt: '햇살이 드는 조용한 카페 안. 배경은 흐릿하게' },
  { key: 'street', label: '도심 거리', prompt: '차분한 유럽풍 도심 거리. 배경은 흐릿하게' },
  { key: 'park', label: '공원', prompt: '초록 나무가 있는 공원 산책길. 배경은 흐릿하게' },
  { key: 'beach', label: '바닷가', prompt: '맑은 날 바닷가 모래사장. 배경은 흐릿하게' },
  { key: 'office', label: '사무실', prompt: '창이 넓고 정돈된 현대적인 사무실. 배경은 흐릿하게' },
  { key: 'home', label: '집 실내', prompt: '자연광이 드는 아늑한 거실. 배경은 흐릿하게' },
  { key: 'custom', label: '직접 적기' },
] as const;
export type Background = (typeof BACKGROUNDS)[number]['key'];
export const isBackground = (v: string): v is Background => BACKGROUNDS.some(b => b.key === v);
/** 착용컷 프롬프트에 넣을 배경 설명 */
export function backgroundPrompt(key?: string, note?: string): string {
  if (key === 'custom' && note?.trim()) return `${note.trim()}. 인물과 옷이 주인공이 되도록 배경은 흐릿하게`;
  const b = BACKGROUNDS.find(x => x.key === key && 'prompt' in x) ?? BACKGROUNDS[0];
  return 'prompt' in b ? b.prompt : '';
}

/** 착용컷 시간대. auto는 배경에 맞는 자연스러운 빛을 작업자가 고른다 */
export const SHOT_TIMES = [
  { key: 'auto', label: '배경에 맞게' },
  { key: 'morning', label: '아침', prompt: '맑은 아침, 부드럽고 낮은 각도의 햇빛' },
  { key: 'day', label: '한낮', prompt: '밝은 한낮, 고르게 퍼진 자연광' },
  { key: 'sunset', label: '노을', prompt: '해 질 녘, 따뜻한 노을빛' },
  { key: 'night', label: '밤', prompt: '밤, 가로등과 실내 조명이 비추는 분위기' },
] as const;
export type ShotTime = (typeof SHOT_TIMES)[number]['key'];
export const isShotTime = (v: string): v is ShotTime => SHOT_TIMES.some(t => t.key === v);
/** 착용컷 프롬프트에 넣을 시간대 설명 (auto나 모르는 값이면 빈 문자열) */
export function timePrompt(key?: string): string {
  const t = SHOT_TIMES.find(x => x.key === key && 'prompt' in x);
  return t && 'prompt' in t ? t.prompt : '';
}
/** 착용컷 포즈. 기본은 자연스럽게 서기. 전신이 다 보이게 찍으므로 앉은 자세도 신발까지 보이게 한다 */
export const POSES = [
  { key: 'stand', label: '자연스럽게 서기', prompt: '자연스럽게 서 있는 자세' },
  { key: 'walk', label: '걷는 모습', prompt: '한 발을 앞으로 내디디며 걷는 자연스러운 자세' },
  { key: 'turn', label: '살짝 비켜 서기', prompt: '몸을 살짝 옆으로 돌리고 얼굴은 카메라를 보는 자세' },
  { key: 'hand', label: '주머니 · 가방에 손', prompt: '한 손을 주머니나 가방에 가볍게 얹은 편한 자세' },
  { key: 'cross', label: '다리 교차해 서기', prompt: '서서 한 발을 다른 발 앞에 살짝 겹친 자세. 두 신발이 모두 보이게' },
  { key: 'lean', label: '벽에 기대기', prompt: '어깨나 등을 벽에 가볍게 기대고 선 편한 자세. 배경에 벽이 없으면 그곳에 어울리는 기둥 · 난간 · 나무에 기댄다. 옷이 가려지지 않게' },
  { key: 'sweep', label: '머리 쓸어 넘기기', prompt: '서서 한 손으로 옆머리를 귀 뒤로 쓸어 넘기는 자세. 팔이 상의를 가리지 않게' },
  { key: 'hem', label: '치맛자락 살짝 잡기', prompt: '서서 한 손으로 치마나 긴 겉옷의 자락을 옆으로 살짝 잡은 자세. 기장과 퍼지는 모양이 그대로 보이게 하고, 치마나 긴 겉옷이 없으면 그 손은 옆에 자연스럽게 내린다' },
  { key: 'sit', label: '의자에 앉기', prompt: '등받이 없는 의자에 앉은 자세. 신발까지 다 보이게' },
] as const;
export type Pose = (typeof POSES)[number]['key'];
export const isPose = (v: string): v is Pose => POSES.some(p => p.key === v);
/** 착용컷 프롬프트에 넣을 포즈 설명 (없거나 모르는 값이면 서 있는 자세) */
export function posePrompt(key?: string): string {
  return (POSES.find(p => p.key === key) ?? POSES[0]).prompt;
}
/** 착용컷 메모 길이 상한. 요청 창과 서버 액션이 같이 쓴다 */
export const SHOT_MEMO_MAX = 120;

/** 자동: 코디의 헤어 소품에 어울리는 헤어. 소품이 없으면 긴 생머리 */
export function autoHair(items: Pick<Item, 'name' | 'attrs'>[]): Exclude<Hair, 'auto'> {
  const text = items.filter(it => accGroupOf(it.attrs.subtype ?? '')?.key === 'hair' || /헤어|리본|핀|집게|곱창|스크런치|머리끈/.test(it.name))
    .map(it => `${it.name} ${it.attrs.subtype ?? ''}`).join(' ');
  if (!text) return 'straight';
  if (/헤어\s*밴드|머리띠/.test(text)) return 'straight';
  if (/집게/.test(text)) return 'updo';
  if (/곱창|스크런치|머리끈/.test(text)) return 'ponytail';
  return 'half';
}

/**
 * 주인이 이름을 정하지 않은 착용컷의 기본 이름(input.title). 상담 · 착용컷 수정 · 맡김표가 넣는 기본값과 같다.
 * 이 이름이면 작업자가 검수하며 코디 이름을 지어 결과(result.title)에 담고, 화면 · 갤러리는 그 이름을 쓴다
 */
export const UNNAMED_SHOTS = ['Styling room 코디', '예시 코디 착용컷', '갤러리 코디', '상담 착용컷', '착용컷 코디', '코디'];
export const needsShotTitle = (title: unknown) => { const t = String(title ?? '').trim(); return !t || UNNAMED_SHOTS.includes(t); };
