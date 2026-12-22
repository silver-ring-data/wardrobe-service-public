// 시연용 계정이 보는 이야기 (이슈 #449): 가상의 한 사람이 출근룩과 데이트룩으로 매장을 찾는다. 누구의 옷장도 읽지 않는다.
// 옷은 샘플 옷(src/lib/samples.ts)이고, 날짜는 들어온 날을 기준으로 계산해 언제 보아도 최근 일이 되게 한다.
// 옷 번호는 key로만 적는다. 이야기를 고친 뒤에는 npm test의 demo-story.test.ts가 옷 · 룩 · 사진이 서로 맞는지 확인한다.
import type { AiJob } from '@/lib/ai-jobs';
import type { ConsultMessageRow, ConsultView } from '@/lib/consults';
import type { Look, Volume } from '@/app/actions';
import type { Plan } from '@/lib/calendar';
import type { CardProfile } from '@/lib/card-profile';
import type { CardChange } from '@/lib/customer-card';
import { checkupSummary, computeInsights } from '@/lib/insights';
import { todayKst, type LookDays } from '@/lib/look-days';
import { sampleId as id, sampleItems } from '@/lib/samples';
import type { Item } from '@/lib/wardrobe';

type Obj = Record<string, unknown>;

/** 착용컷 사진. 아직 받지 않은 것은 빈 글자로 두며, 그 사진이 필요한 의뢰와 룩은 보이지 않는다 */
const SHOTS = {
  officeClosed: '', office: '', officeTrench: '', cafe: '', cafeSmile: '', walk: '', dinner: '', trenchBefore: '',
};
/** 사지 않은 옷: 이야기에서 구매 상담을 받고 사지 않기로 했다 */
const NOT_BOUGHT = ['shoes-flat-black'];
/** 이야기 도중에 산 옷: 첫 옷장 점검 때는 없었다 */
const BOUGHT_LATER = ['outer-trench-beige', 'outer-cardigan-gray'];

const WEAR = {
  office: ['outer-blazer-black', 'top-shirt-white', 'bottom-slacks-gray', 'shoes-loafer-black', 'bag-tote-brown'],
  officeTrench: ['outer-trench-beige', 'top-shirt-white', 'bottom-slacks-gray', 'shoes-loafer-black', 'bag-tote-brown'],
  cafe: ['dress-shirt-sky', 'outer-cardigan-gray', 'shoes-sneakers-white', 'bag-eco-ivory'],
  walk: ['outer-cardigan-gray', 'top-turtleneck-black', 'bottom-skirt-black', 'shoes-ankle-black', 'acc-muffler-gray'],
  dinner: ['outer-coat-black', 'dress-midi-black', 'shoes-pumps-black', 'bag-shoulder-black', 'jewel-pearl'],
};
const wear = (k: keyof typeof WEAR) => WEAR[k].map(id);
/** 글 속의 옷: 화면에서 옷 이름으로 보인다 */
const it = (key: string) => `{{${id(key)}}}`;

/** 룩 번호 (저장된 권 · 달력과 같은 모양이어야 해서 36자로 둔다) */
const lookId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LOOK = { office: lookId(1), officeTrench: lookId(2), cafe: lookId(3), walk: lookId(4), dinner: lookId(5) };

export type DemoStory = {
  items: Item[]; looks: Look[]; showcase: string[]; volumes: Volume[]; days: LookDays; plans: Record<string, Plan[]>;
  card: CardProfile; consults: ConsultView[]; jobs: AiJob[];
};

/** base: 샘플 옷 사진이 있는 자리의 주소. today: 한국 날짜 */
export function demoStory(base: string, today = todayKst(), shots: Record<keyof typeof SHOTS, string> = SHOTS): DemoStory {
  const dateOf = (offset: number) => new Date(Date.parse(today) + offset * 86_400_000).toISOString().slice(0, 10);
  const iso = (offset: number, time: string, plus = 0) => new Date(Date.parse(`${dateOf(offset)}T${time}:00+09:00`) + plus * 60_000).toISOString();
  const said = (offset: number) => new Date(dateOf(offset)).toLocaleDateString('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short' });
  const every = sampleItems(base), cut = (key: string) => every.find(x => x.id === id(key))!.src!;

  const items = every.filter(x => !NOT_BOUGHT.some(k => id(k) === x.id))
    .map(x => (x.id === id('outer-trench-beige') ? { ...x, attrs: { ...x.attrs, purchase_size: 'S' } } : x));

  // ── 달력 ───────────────────────────────────────────
  // 첫 출근은 열이레 전부터 처음 오는 월요일, 회의는 그 주 수요일
  const firstWork = -17 + (8 - new Date(dateOf(-17)).getUTCDay()) % 7;
  const DAY = { firstWork, trenchWork: firstWork + 2, cafe: -6, walk: -2, dinner: 3 };
  const plans: Record<string, Plan[]> = Object.fromEntries(([
    [DAY.firstWork, '09:00', '첫 출근', '서울 중구'], [DAY.trenchWork, '10:00', '팀 회의', '서울 중구'], [DAY.cafe, '14:00', '카페 데이트', '서울 성동구'], [DAY.walk, '15:00', '전시 데이트', '서울 종로구'],
    [DAY.dinner, '19:00', '기념일 저녁', '서울 용산구'], [6, '12:30', '친구들 약속', '서울 마포구'],
  ] as const).map(([d, time, title, place]) => [dateOf(d), [{ time, title, place }]]));

  // ── 갤러리 ─────────────────────────────────────────
  // 착용컷이 오기 전에는 옷을 늘어놓은 사진(매장 안내의 예시 룩)으로 보인다
  const looks = ([
    ['dinner', '기념일 저녁', -1, shots.dinner || '/interiors/tour-look-dinner-v1.webp', '검정으로 맞추고 진주 귀걸이로 얼굴을 밝혔어요.'],
    ['walk', '전시 데이트', -4, shots.walk || '/interiors/tour-look-walk-v1.webp', '터틀넥과 미디스커트에 회색 머플러로 포근하게 맞췄어요.'],
    ['cafe', '카페 데이트', -8, shots.cafeSmile, '셔츠 원피스에 가디건을 걸쳐 힘을 뺀 데이트룩이에요.'],
    ['officeTrench', '트렌치코트 출근', -18, shots.officeTrench, '재킷 대신 트렌치코트로 바꿔 인상이 부드러워졌어요.'],
    ['office', '첫 출근', -20, shots.office || '/interiors/tour-look-office-v1.webp', '셔츠와 슬랙스에 갈색 가방으로 부드러움을 더했어요.'],
  ] as const).filter(([, , , src]) => src).map(([k, title, d, src, reason]): Look => ({ id: LOOK[k], title, reason, item_ids: wear(k), created_at: iso(d, '20:00'), src }));
  const has = (look: string) => looks.some(l => l.id === look);
  const volumes = [
    { id: 'demo-date', title: '꾸민 티 안 나는 데이트', look_ids: [LOOK.cafe, LOOK.walk, LOOK.dinner] },
    { id: 'demo-office', title: '새 직장에서의 첫 달', look_ids: [LOOK.office, LOOK.officeTrench] },
  ].map(v => ({ ...v, look_ids: v.look_ids.filter(has) }));
  const days: LookDays = Object.fromEntries(([
    [DAY.firstWork, LOOK.office, '첫인상은 단정하게'], [DAY.trenchWork, LOOK.officeTrench, '더 부드러워 보여요'], [DAY.cafe, LOOK.cafe, '많이 걸어요'], [DAY.walk, LOOK.walk, '전시장이 조용해요'], [DAY.dinner, LOOK.dinner, '격식 있는 자리예요'],
  ] as const).filter(([, l]) => has(l)).map(([d, look, why]) => [dateOf(d), { look, why }]));

  // ── 상담 ───────────────────────────────────────────
  const consults: ConsultView[] = [], jobs: AiJob[] = [];
  let jobNo = 900_000_100, msgNo = 900_000_000;
  /** 상담 하나를 연다. job · say는 그 상담에 차례대로 더한다 (min: 상담을 시작한 뒤 지난 분) */
  const open = (title: string, day: number, time: string) => {
    const c: ConsultView = { id: 900_000_001 + consults.length, title, stylist: null, created_at: iso(day, time), updated_at: iso(day, time), messages: [] };
    consults.push(c);
    const at = (min: number) => iso(day, time, min);
    const touch = (when: string) => { if (when > c.updated_at) c.updated_at = when; };
    const say = (min: number, by: 'me' | 'stylist', text: string, more: { data?: Obj; job?: number } = {}) => {
      const m: ConsultMessageRow = { id: ++msgNo, consult_id: c.id, by, text, data: more.data ?? {}, job_id: more.job ?? null, created_at: at(min) };
      c.messages.push(m); touch(m.created_at);
    };
    /** took: 맡긴 뒤 걸린 분, say: 의뢰 글 대신 보일 내 말, slip: 맡기기 전에 확인한 전표 */
    const job = (kind: AiJob['kind'], min: number, took: number, input: Obj, result: Obj, more: { image?: string; say?: string; slip?: { text: string; rows: [string, string][] } } = {}) => {
      const no = ++jobNo, end = at(min + took);
      jobs.push({ id: no, kind, status: 'done', input: { ...input, consult: c.id, log: [{ at: at(min), ev: 'received' }, { at: at(min + 1), ev: 'start' }, { at: end, ev: 'done' }] }, image: more.image ?? null, result, error: '', created_at: at(min), updated_at: end });
      if (more.say) say(min, 'me', more.say, { job: no });
      if (more.slip) say(min, 'stylist', more.slip.text, { job: no, data: { rows: more.slip.rows, step: 'confirm' } });
      touch(end);
      return no;
    };
    return { say, job, at };
  };
  const card = (...changes: CardChange[]) => ({ card: { state: 'applied', changes } });
  const face = { model: 'face', expression: 'smile', hair: 'wave' };

  // A. 출근룩 「새 직장에서의 첫 달」
  {
    const c = open('출근복이 딱딱해 보여요', -30, '20:10');
    c.job('question', 0, 1, { question: '곧 새 직장에 나가요. 출근복이 검정뿐이라 딱딱해 보여요. 딱 붙는 옷은 불편해요.' }, {
      answer: '검정은 그대로 두고, 얼굴 가까이에 밝은 색을 하나만 더하시면 인상이 훨씬 부드러워져요.',
      points: [`${it('top-shirt-white')}에 ${it('bottom-slacks-gray')}만 맞춰도 검정 정장보다 가벼워 보여요`, `가방을 ${it('bag-tote-brown')}으로 바꾸시면 온기가 더해져요`, '허리와 어깨에 여유가 있는 핏으로 골라 드릴게요'],
      item_ids: ['top-shirt-white', 'bottom-slacks-gray', 'bag-tote-brown'].map(id),
      ...card({ key: 'interest', to: '부드러운 출근룩', add: true }, { key: 'avoid', to: '딱 붙는 핏', add: true }),
    });
  }
  {
    const c = open('출근 전에 옷장 점검', -29, '19:30');
    const then = items.filter(x => !BOUGHT_LATER.some(k => id(k) === x.id));
    c.job('question', 0, 4, { mode: 'checkup', use: '출근', question: '출근할 때 입을 만한 옷이 충분한지 봐 주세요', summary: checkupSummary(computeInsights(then, []), '') }, {
      answer: '상의와 하의는 넉넉한데, 출근할 때 걸칠 밝은 겉옷이 비어 있어요.',
      checkup: {
        worn: [`${it('outer-blazer-black')}는 셔츠와 니트에 모두 어울려 출근복의 중심이 돼요.`, `${it('bottom-slacks-gray')}는 검정 상의의 무게를 덜어 줘요.`],
        idle: [`${it('top-shirt-sky')}는 ${it('bottom-slacks-gray')}와 입으시면 얼굴이 환해 보여요.`, `${it('bottom-chino-beige')}는 ${it('top-knit-ivory')}와 맞추시면 부드러운 출근복이 돼요.`],
        gaps: [{ want: '베이지 계열의 긴 겉옷', why: `겉옷 세 벌이 모두 검정이에요. ${it('top-shirt-white')}와 ${it('bottom-slacks-gray')} 위에 걸치시면 바로 쓰실 수 있어요.` }],
      },
      item_ids: ['top-shirt-sky', 'bottom-chino-beige'].map(id),
    });
    c.job('outfit', 9, 6, { request: '쉬고 있는 옷을 살려서 출근 코디를 추천해 주세요.', base_ids: [id('top-shirt-sky')], fill: 'fresh' }, { looks: [
      { title: '하늘색으로 여는 월요일', best: true, item_ids: ['top-shirt-sky', 'bottom-slacks-gray', 'shoes-loafer-black', 'bag-tote-brown'].map(id), reason: '쉬고 있던 하늘색 셔츠를 회색 슬랙스에 맞춰 정장보다 가볍게 풀었어요.',
        fits: [{ want: '안 입던 옷 살리기', fit: 'yes', why: `쉬고 있던 ${it('top-shirt-sky')}가 중심이에요.` }, { want: '출근', fit: 'yes', why: '깃이 있는 상의와 로퍼라 단정해요.' }] },
      { title: '베이지 면바지의 금요일', item_ids: ['top-shirt-sky', 'bottom-chino-beige', 'acc-belt-brown', 'shoes-loafer-black', 'bag-tote-brown'].map(id), reason: '벨트와 가방을 같은 갈색으로 이어 편하지만 흐트러져 보이지 않아요.',
        fits: [{ want: '안 입던 옷 살리기', fit: 'yes', why: '셔츠와 면바지 두 벌을 함께 살렸어요.' }, { want: '출근', fit: 'maybe', why: '복장이 자유로운 날에 더 어울려요.' }] },
    ] });
  }
  {
    const c = open('트렌치코트와 가디건 비교', -27, '21:05');
    const no = c.job('compare', 0, 7, { candidates: [{ name: '베이지 트렌치코트' }, { name: '회색 브이넥 가디건' }], images: [cut('outer-trench-beige'), cut('outer-cardigan-gray')], memo: '출근할 때 걸칠 밝은 겉옷을 찾아요. 하나만 산다면 어느 쪽이 나을까요?' }, {
      pick: 0, headline: '트렌치코트를 먼저 들이시는 것을 권해 드려요', reason: `비어 있던 밝은 긴 겉옷 자리를 채워 줘요. ${it('top-shirt-white')} · ${it('bottom-slacks-gray')}와 바로 입으실 수 있어요.`,
      options: [
        { name: '베이지 트렌치코트', seg: 'outer', subtype: '코트', verdict: 'buy', why: '가지고 계신 겉옷에 없는 색과 길이예요. 출근과 주말에 모두 쓰실 수 있어요.', duplicates: [] },
        { name: '회색 브이넥 가디건', seg: 'outer', subtype: '가디건', verdict: 'think', why: '편하게 걸치기 좋지만 첫 출근의 겉옷으로는 조금 가벼워요. 실내용으로는 좋은 선택이에요.', duplicates: [] },
      ],
      checks: ['어깨와 소매 길이가 맞는지 치수표를 확인해 주세요'],
    });
    c.say(12, 'me', '트렌치코트로 할게요. 가디건은 찜해 주세요.');
    c.say(12, 'stylist', '트렌치코트가 도착하면 맡겨 주세요. 가디건은 찜한 옷에 보관해 드렸어요.');
    c.job('question', 14, 1, { parent_id: no, question: '사이즈는 S가 맞을까요? 상의는 늘 S를 입고 키는 162예요.' }, {
      answer: '네, S로 권해 드려요. 재킷 위에 겹쳐 입지 않으신다면 품이 충분해요.', points: ['소매가 손등을 덮으면 수선보다 교환이 나아요'], item_ids: [],
      ...card({ key: 'top_size', to: 'S', from: '' }, { key: 'height', to: '162', from: '' }),
    });
  }
  {
    const c = open('베이지 트렌치코트 추가', -24, '20:40');
    const trench = every.find(x => x.id === id('outer-trench-beige'))!, { subtype, ...attrs } = trench.attrs;
    const done = { clothes_id: trench.id, seg: trench.seg, subtype, name: trench.name, option: '베이지 / M', image: trench.src!, applied: true, attrs: { ...attrs, purchase_size: 'M' }, owner_keys: ['option', 'purchase_size'] };
    c.job('pressing', 0, shots.trenchBefore ? 16 : 7, {
      clothes_id: trench.id, name: trench.name, memo: '벨트까지 한 벌이에요',
      ...(shots.trenchBefore ? { past: [{ at: c.at(7), again: c.at(10), failed: false, how: 'continue', fix: '벨트를 앞에서 묶은 모습으로 해 주세요', result: { ...done, image: shots.trenchBefore, applied: false } }] } : {}),
    }, done);
    c.say(20, 'me', '사이즈를 잘못 적었어요. M이 아니라 S예요.');
    c.say(20, 'stylist', '사이즈를 S로 고쳐 두었어요. 2층 아우터에 걸려 있어요.');
  }
  {
    const c = open('첫 출근 코디', -20, '19:50');
    const ask = { request: '첫 출근에 입을 코디예요. 단정하지만 딱딱하지 않게 부탁드려요.', base_ids: [id('top-shirt-white')], fill: 'wardrobe' };
    c.job('outfit', 0, 6, ask, { looks: [
      { title: '흐트러짐 없는 검정', best: true, item_ids: ['outer-blazer-black', 'top-shirt-white', 'bottom-slacks-black', 'shoes-loafer-black', 'bag-shoulder-black'].map(id), reason: '위아래 검정을 맞춰 가장 단정한 첫인상이에요.',
        fits: [{ want: '단정하게', fit: 'yes', why: '재킷과 슬랙스의 색이 이어져 정돈돼 보여요.' }, { want: '딱딱하지 않게', fit: 'maybe', why: '검정이 많아 조금 무거워 보일 수 있어요.' }] },
    ] }, { slip: { text: '101 스타일링 아틀리에에 코디 추천을 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['용도', '입을 날 있음'], ['날짜', said(DAY.firstWork)], ['일정', '09:00 첫 출근 · 서울 중구'], ['넣을 옷', '흰색 셔츠'], ['채우기', '옷장 옷으로만']] }, say: ask.request });
    c.job('outfit', 11, 6, { ...ask, request: `${ask.request} 앞서 받은 코디와는 다르게요.` }, { looks: [
      { title: '회색으로 푼 첫 출근', best: true, item_ids: wear('office'), reason: '하의를 회색으로, 가방을 갈색으로 바꿔 같은 재킷인데도 한결 부드러워요.',
        fits: [{ want: '단정하게', fit: 'yes', why: '셔츠와 재킷이 자리를 잡아 줘요.' }, { want: '딱딱하지 않게', fit: 'yes', why: `${it('bag-tote-brown')}과 ${it('bottom-slacks-gray')}가 검정의 무게를 덜어 줘요.` }] },
      { title: '니트로 푼 첫 출근', item_ids: ['outer-blazer-black', 'top-knit-ivory', 'bottom-slacks-gray', 'shoes-loafer-black', 'bag-tote-brown'].map(id), reason: '셔츠 대신 니트를 넣어 가장 포근한 인상이에요.',
        fits: [{ want: '단정하게', fit: 'maybe', why: '깃이 없어 첫날에는 조금 편해 보일 수 있어요.' }, { want: '딱딱하지 않게', fit: 'yes', why: '아이보리 니트가 얼굴을 환하게 해 줘요.' }] },
    ] }, { say: '조금 무난해요. 같은 조건으로 다른 코디를 추천해 주세요.' });
    if (shots.officeClosed && shots.office) {
      const shot = { item_ids: wear('office'), comment: '회색 슬랙스와 갈색 토트백이 보이도록 정면에서 담았어요.', look_id: LOOK.office };
      c.job('look_image', 20, 24, {
        ...face, title: '첫 출근', item_ids: wear('office'), background: 'studio', pose: 'stand',
        past: [{ at: c.at(31), again: c.at(34), failed: false, how: 'continue', fix: '블레이저 단추를 풀어 주세요', result: { ...shot, image: shots.officeClosed } }],
      }, { ...shot, image: shots.office });
      c.say(46, 'stylist', `착용컷을 갤러리에 싣고 ${said(DAY.firstWork)} 달력에 걸어 두었어요.`);
    }
  }
  if (shots.office && shots.officeTrench) {
    const c = open('겉옷만 바꿔 비교', -18, '21:15');
    const no = c.job('look_image', 0, 11, { ...face, title: '트렌치코트 출근', item_ids: wear('officeTrench'), background: 'studio', pose: 'stand' }, {
      image: shots.officeTrench, item_ids: wear('officeTrench'), comment: '다른 옷은 그대로 두고 겉옷만 트렌치코트로 바꿨어요.', look_id: LOOK.officeTrench,
    }, { say: '첫 출근 코디에서 겉옷만 트렌치코트로 바꿔 다시 찍어 주세요.' });
    c.job('question', 14, 3, {
      mode: 'shots', question: '회의가 있는 날에 입을 거예요. 부드러워 보이는 쪽이 좋아요', images: [shots.office, shots.officeTrench],
      shots: [{ title: '첫 출근', item_ids: wear('office'), look_id: LOOK.office }, { title: '트렌치코트 출근', item_ids: wear('officeTrench'), look_id: LOOK.officeTrench, job: no }],
    }, {
      answer: '「트렌치코트 출근」을 권해 드려요. 베이지가 얼굴을 밝혀 부드러운 인상이에요.', item_ids: [],
      shots: { pick: 1, notes: ['가장 단정해요. 처음 뵙는 자리에 더 어울려요.', '같은 옷인데 겉옷의 색만으로 분위기가 풀렸어요.'], fits: [
        [{ want: '회의', fit: 'yes', why: '재킷의 어깨선이 또렷해요.' }, { want: '부드러워 보이게', fit: 'maybe', why: '검정 겉옷이라 조금 무게가 있어요.' }],
        [{ want: '회의', fit: 'yes', why: '셔츠 깃이 보여 단정함이 남아요.' }, { want: '부드러워 보이게', fit: 'yes', why: '베이지와 회색이 밝게 이어져요.' }],
      ] },
    });
    c.say(19, 'stylist', `「트렌치코트 출근」을 ${said(DAY.trenchWork)} 달력에 걸어 두었어요.`);
  }

  // B. 데이트룩 「꾸민 티 안 나게」
  {
    const c = open('꾸민 티 안 나는 데이트', -12, '22:00');
    c.job('question', 0, 1, { question: '곧 데이트가 있는데 꾸민 티가 나는 건 싫어요. 그래도 단정하고 여리여리해 보이면 좋겠어요.' }, {
      answer: '한 벌로 끝나는 옷에 편한 신발을 맞추시면 애쓴 느낌 없이 단정해요.',
      points: [`${it('dress-shirt-sky')}에 ${it('shoes-sneakers-white')}처럼 힘을 뺀 신발이 잘 어울려요`, '장식은 한 군데에만 두시는 것이 좋아요', '얇은 겉옷을 어깨에 걸치시면 선이 여리해 보여요'],
      item_ids: ['dress-shirt-sky', 'shoes-sneakers-white'].map(id), ...card({ key: 'moods', to: '단정한', add: true }, { key: 'moods', to: '여리여리한', add: true }),
    });
  }
  {
    const c = open('검정 발레 플랫 구매 상담', -10, '20:20');
    const flat = { name: '검정 발레 플랫', seg: 'heels', subtype: '플랫' };
    const first = { verdict: 'think', headline: '조금 더 생각해 보셔도 좋아요', reason: `굽이 낮은 검정 가죽 신발로는 ${it('shoes-loafer-black')}가 이미 있어요. 입으실 옷도 많이 겹쳐요.` };
    const no = c.job('purchase', 0, 5, { name: flat.name, memo: '데이트할 때 신고 싶어요. 살까요?' }, {
      ...flat, ...first, duplicates: [{ id: id('shoes-loafer-black'), level: 'similar', why: '검정 가죽에 굽이 낮은 점이 같아요.' }], pair_ids: ['dress-shirt-sky', 'bottom-denim-mid'].map(id),
    }, { image: cut('shoes-flat-black') });
    const text = '로퍼와는 느낌이 달라요. 발등이 보여서 훨씬 가벼워 보여요.';
    c.job('purchase', 9, 4, { name: flat.name, appeal: { of: no, ...first, reason: '굽이 낮은 검정 가죽 신발로는 로퍼가 이미 있어요.', text, not_dup: [id('shoes-loafer-black')] } }, {
      ...flat, verdict: 'skip', headline: '이번에는 안 사도 돼요', reason: `말씀대로 로퍼와는 인상이 달라요. 다만 가벼운 느낌은 ${it('shoes-sneakers-white')}와 ${it('shoes-pumps-black')}로도 충분히 내실 수 있어요.`,
      duplicates: [], pair_ids: ['dress-shirt-sky'].map(id),
    }, { image: cut('shoes-flat-black') });
    c.say(16, 'me', '그러네요. 이번에는 사지 않을게요.');
    c.say(16, 'stylist', '잘 생각하셨어요. 마음이 바뀌시면 언제든 다시 봐 드릴게요.');
  }
  {
    const c = open('카페 데이트 코디', -8, '19:15');
    c.say(0, 'me', '찜해 두었던 회색 가디건을 샀어요. 데이트에 입고 싶어요.');
    c.job('outfit', 1, 6, { request: '카페에서 만나요. 꾸민 티가 나지 않게 부탁드려요.', base_ids: ['dress-shirt-sky', 'outer-cardigan-gray'].map(id), fill: 'wardrobe' }, { looks: [
      { title: '카페의 오후', best: true, item_ids: ['dress-shirt-sky', 'outer-cardigan-gray', 'shoes-pumps-black', 'bag-shoulder-black'].map(id), reason: '셔츠 원피스에 펌프스로 선을 정리했어요.',
        fits: [{ want: '꾸민 티 안 나게', fit: 'maybe', why: '펌프스가 조금 차려입은 느낌을 줘요.' }] },
    ] }, { say: '카페에서 만나요. 꾸민 티가 나지 않게 부탁드려요.', slip: { text: '101 스타일링 아틀리에에 코디 추천을 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['용도', '입을 날 있음'], ['날짜', said(DAY.cafe)], ['일정', '14:00 카페 데이트 · 서울 성동구'], ['넣을 옷', '하늘색 셔츠 원피스 · 회색 브이넥 가디건'], ['채우기', '옷장 옷으로만']] } });
    c.job('outfit', 12, 6, { request: '카페에 갔다가 많이 걸어요. 굽이 낮은 신발로 바꿔 주세요.', base_ids: ['dress-shirt-sky', 'outer-cardigan-gray'].map(id), fill: 'mixed' }, { looks: [
      { title: '걷기 좋은 카페 데이트', best: true, item_ids: wear('cafe'), reason: '스니커즈와 에코백으로 힘을 빼 애쓴 느낌이 없어요.',
        fits: [{ want: '많이 걷기', fit: 'yes', why: `${it('shoes-sneakers-white')}라 오래 걸어도 편해요.` }, { want: '꾸민 티 안 나게', fit: 'yes', why: '장식 없이 색만 맞췄어요.' }] },
      { title: '리본 하나만 더', item_ids: wear('cafe'), extras: [{ slot: '헤어', name: '아이보리 새틴 헤어 리본' }], reason: '머리에 리본 하나만 더하시면 사진이 심심하지 않아요. 옷장에 없는 소품이라 글로 적어 드려요.',
        fits: [{ want: '많이 걷기', fit: 'yes', why: '신발은 그대로예요.' }, { want: '꾸민 티 안 나게', fit: 'maybe', why: '리본이 크면 눈에 띄어요. 폭이 좁은 것이 좋아요.' }] },
    ] }, { say: '펌프스는 어려워요. 많이 걸을 거예요. 다른 조건으로 코디를 추천해 주세요.' });
    if (shots.cafe && shots.cafeSmile) {
      const shot = { item_ids: wear('cafe'), comment: '창가의 햇살 아래에서 가볍게 담았어요.', look_id: LOOK.cafe };
      c.job('look_image', 22, 23, {
        ...face, expression: 'bright', title: '카페 데이트', item_ids: wear('cafe'), background: 'cafe', time: 'day', pose: 'stand',
        past: [{ at: c.at(32), again: c.at(35), failed: false, how: 'continue', fix: '표정만 활짝 웃는 모습으로 바꿔 주세요', result: { ...shot, image: shots.cafe } }],
      }, { ...shot, image: shots.cafeSmile });
    }
  }
  {
    const c = open('전시 데이트 코디 평가', -4, '20:30');
    c.job('question', 0, 4, { mode: 'critique', item_ids: wear('walk'), question: '전시 데이트에 입으려고 골라 봤어요. 너무 어둡지 않나요?' }, {
      answer: '차분한 전시장에 잘 어울려요. 어두운 색이지만 회색이 풀어 줘서 무겁지 않아요.',
      review: { good: [`${it('outer-cardigan-gray')}과 ${it('acc-muffler-gray')}의 회색이 위아래로 이어져요`, `${it('bottom-skirt-black')}의 길이가 걸을 때 예뻐요`], improve: [`실내에서는 ${it('acc-muffler-gray')}를 가방에 걸어 두시면 목선이 보여요`], etc: ['앞머리를 가볍게 내리시면 얼굴이 더 환해 보여요'] },
      item_ids: ['outer-cardigan-gray', 'acc-muffler-gray'].map(id),
    });
    if (shots.walk) c.job('look_image', 8, 12, { ...face, title: '전시 데이트', item_ids: wear('walk'), background: 'studio', pose: 'walk', bangs: 'seethrough', side: 'layer' }, { image: shots.walk, item_ids: wear('walk'), comment: '스커트가 움직이는 모습이 보이게 걷는 순간을 담았어요.', look_id: LOOK.walk });
  }
  {
    const c = open('기념일 저녁 코디', -1, '19:00');
    c.job('outfit', 0, 6, { request: '기념일 저녁이에요. 이날만은 조금 차려입고 싶어요.', base_ids: [id('dress-midi-black')], fill: 'wardrobe' }, { looks: [
      { title: '진주 하나로 밝힌 저녁', best: true, item_ids: wear('dinner'), reason: '검정으로 맞추고 진주 귀걸이로 얼굴만 밝혔어요. 차려입었지만 과하지 않아요.',
        fits: [{ want: '기념일', fit: 'yes', why: '펌프스와 귀걸이가 자리에 어울려요.' }, { want: '조금만 차려입기', fit: 'yes', why: '빛나는 것은 귀걸이 하나예요.' }] },
      { title: '은빛 목걸이의 저녁', item_ids: ['outer-coat-black', 'dress-midi-black', 'shoes-pumps-black', 'bag-shoulder-black', 'jewel-necklace-silver'].map(id), reason: '목선이 드러나는 원피스라 목걸이도 잘 보여요.',
        fits: [{ want: '기념일', fit: 'yes', why: '목선에 시선이 모여요.' }, { want: '조금만 차려입기', fit: 'yes', why: '다른 장식은 두지 않았어요.' }] },
    ] });
    if (shots.dinner) c.job('look_image', 9, 12, { ...face, hair: 'lowbun', title: '기념일 저녁', item_ids: wear('dinner'), background: 'street', time: 'night', pose: 'stand' }, { image: shots.dinner, item_ids: wear('dinner'), comment: '가로등 빛 아래에서 귀걸이가 보이도록 담았어요.', look_id: LOOK.dinner });
    c.say(24, 'me', `${said(DAY.dinner)} 달력에 걸고, 데이트 룩을 한 권으로 엮어 주세요.`);
    c.say(24, 'stylist', '달력에 걸고 「꾸민 티 안 나는 데이트」로 엮어 두었어요. 갤러리에서 보실 수 있어요.');
  }
  {
    const c = open('하늘색 셔츠 원피스 수선', -1, '21:30');
    const dress = every.find(x => x.id === id('dress-shirt-sky'))!, { subtype, ...attrs } = dress.attrs;
    c.job('pressing', 0, 8, { mode: 'repair', clothes_id: dress.id, name: dress.name, seg: dress.seg, subtype, attrs, memo: '치맛단의 구김을 펴 주세요' }, { clothes_id: dress.id, mode: 'repair', seg: dress.seg, name: dress.name, image: dress.src!, applied: true });
  }

  const memo = (d: number, text: string) => ({ text, at: dateOf(d) });
  return {
    items, looks, volumes: volumes.filter(v => v.look_ids.length), showcase: [LOOK.dinner].filter(has), days, plans, consults, jobs: jobs.sort((a, b) => b.id - a.id),
    card: { interest: ['부드러운 출근룩'], interest_at: dateOf(-30), moods: ['단정한', '여리여리한'], avoid: ['딱 붙는 핏'], memos: [memo(-30, '새 직장에 나가기 시작했어요'), memo(-12, '꾸민 티가 나는 건 싫어요'), memo(-8, '데이트할 때 많이 걸어요')] },
  };
}
