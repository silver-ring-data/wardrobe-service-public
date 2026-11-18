// 100 프레싱 룸 직원(다람쥐)의 임시 그림. 스팀 다리미를 든 다람쥐를 벡터로 그린다.
// 다른 직원(staff-*-v3.webp)과 같은 결: 앞을 보는 작은 체형, 회갈색 윤곽선, 연한 베이지 면, 점 눈.
// GPT 그림(handoff/gpt.md)이 오면 이 파일을 지우고 public/interiors/staff-squirrel-*.webp로 바꾼다.
// 이미지 파일이 아니라 코드라서 img의 data URI로 쓴다 (기존 직원과 같은 자세 바꾸기 애니메이션을 그대로 쓴다).

type Pose = 'idle' | 'blink' | 'work-a' | 'work-b';

const LINE = '#6f655d';
const FILL = '#ebe3d8';
const TAIL = '#e2d8ca';
const LIGHT = '#f8f4ee';

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke="${LINE}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

// 꼬리: 몸 뒤 오른쪽에서 크게 말려 올라간다. 안쪽 결 한 줄
const tail = `<path d="M60 86C84 86 94 64 86 44C80 30 64 26 60 38C57 47 70 50 72 58C74 67 67 73 60 74" fill="${TAIL}"/>
<path d="M78 46C82 54 82 64 76 72" stroke-width="2"/>`;
// 몸통과 발
const body = `<path d="M33 90C29 76 32 63 50 61C68 63 71 76 67 90Z" fill="${FILL}"/>
<path d="M42 90v-4M58 90v-4" stroke-width="2.4"/>
<path d="M43 72C46 68 54 68 57 72" stroke-width="2" opacity=".55"/>`;
// 머리: 귀 끝의 술, 점 눈 또는 감은 눈, 작은 코
const head = (blink: boolean) => `<path d="M35 33C32 26 32 19 35 14C40 17 43 22 44 28" fill="${FILL}"/>
<path d="M65 33C68 26 68 19 65 14C60 17 57 22 56 28" fill="${FILL}"/>
<path d="M35 14l-1.5-3M35 14l1.5-3M65 14l1.5-3M65 14l-1.5-3" stroke-width="1.8"/>
<ellipse cx="50" cy="43" rx="21" ry="18" fill="${FILL}"/>
${blink ? '<path d="M40 43q3 2.5 6 0M54 43q3 2.5 6 0" stroke-width="2.4"/>' : `<circle cx="43" cy="43" r="2.4" fill="${LINE}" stroke="none"/><circle cx="57" cy="43" r="2.4" fill="${LINE}" stroke="none"/>`}
<path d="M48 49.5h4l-2 2.5z" fill="${LINE}" stroke-width="1.6"/>`;
// 스팀 다리미 (옆모습, 앞코가 왼쪽): dy만큼 위아래로 움직인다. 앞발 둘이 손잡이를 잡는다
const iron = (dy: number) => `<g transform="translate(0 ${dy})">
<path d="M29 82H69V75C69 71 66 69 62 69H46C39 69 33 74 29 82Z" fill="${LIGHT}"/>
<path d="M47 69C47 62 62 62 62 69"/>
<path d="M36 78h29" stroke-width="2" opacity=".6"/>
<circle cx="48" cy="64.5" r="3.6" fill="${FILL}"/><circle cx="61" cy="64.5" r="3.6" fill="${FILL}"/>
</g>`;
// 김: 다리미 앞코에서 오르는 두 줄 / 다리미 밑에서 양옆으로 퍼지는 김
const steamUp = `<path d="M24 76c-3-3 1-5-1-8M19 70c-3-3 1-5-1-8" stroke-width="2.2" opacity=".7"/>`;
const steamSide = `<path d="M24 87c-4 0-5-4-1-5M75 87c4 0 5-4 1-5" stroke-width="2.2" opacity=".7"/>`;

const POSES: Record<Pose, string> = {
  idle: svg(tail + body + head(false) + iron(0)),
  blink: svg(tail + body + head(true) + iron(0)),
  'work-a': svg(tail + body + head(false) + iron(-4) + steamUp),
  'work-b': svg(tail + body + head(false) + iron(2) + steamSide),
};

/** 자세별 그림 주소 (data URI) */
export const squirrelArt = (pose: string) => 'data:image/svg+xml,' + encodeURIComponent(POSES[(pose in POSES ? pose : 'idle') as Pose]);
