'use client';
// 컨시어지 상담 시안: 담당 스타일리스트와 채팅으로 상담하고, 코디 · 착샷 · 구매 판정 · 진열 같은 정해진 업무는
// 스타일리스트가 각 부서(100~103)에 의뢰해 받아 온다. 오른쪽에는 Styling room과 받은 결과물을 둔다.
// 예시 데이터만 쓰며 저장하지 않는다.
import { useEffect, useRef, useState } from 'react';
import type { Item } from '@/lib/wardrobe';
import { LookBoard } from './LookBoard';

export type ProtoItem = { name: string; img: string };

type Dept = 'pressing' | 'atelier' | 'studio' | 'private';
const DEPTS: Record<Dept, { no: number; ko: string; staff: string; task: string }> = {
  atelier: { no: 101, ko: '스타일링 아틀리에', staff: '여우', task: '코디 추천' },
  studio: { no: 102, ko: '포토 스튜디오', staff: '너구리', task: '착샷' },
  private: { no: 103, ko: '프라이빗 상담실', staff: '부엉이', task: '구매 판정' },
  pressing: { no: 100, ko: '프레싱 룸', staff: '다람쥐', task: '옷 맡기기' },
};
const DEPT_KEYS = Object.keys(DEPTS) as Dept[];

/** 시안에서 쓰는 옷의 짧은 이름 (예시 옷 목록의 상품명이 길어 대신 쓴다) */
const SHORT: Record<number, string> = {
  13: '라운드 티', 1: '블랙 플레어 롱스커트', 3: '메리제인 펌프스 7cm', 8: '하트 귀걸이', 33: '플랫 메리제인',
  2: '아이보리 골지 니트', 29: '체크 리본 블라우스', 106: '레더 크롭 재킷', 36: '부클 레그워머', 24: '미니 백팩',
};

/** 부서에서 받아 온 결과물. 같은 업무를 고쳐 다시 받으면 차수가 늘어난다 */
type Result =
  | { type: 'look'; title: string; ids: number[]; note: string }
  | { type: 'photo'; title: string; src: string; note: string }
  | { type: 'verdict'; title: string; src: string; verdict: string; note: string; ids: number[] }
  | { type: 'product'; title: string; src: string; note: string };

type Attach = { kind: 'photo' | 'link' | 'item' | 'look'; label: string; src?: string };
/** 한 통에 붙는 정리된 옵션: 첨부 · 상황 · 상품 옵션 · 기능(부서 업무)과 그 옵션 */
type Extras = { label?: string; attach?: Attach[]; scene?: string[]; product?: string; task?: Dept; taskOpts?: string };

type Msg =
  | ({ by: 'me'; at: string; text: string } & Extras)
  | { by: 'stylist'; at: string; text: string; points?: string[]; offer?: { dept: Dept; label: string } }
  /** 부서 의뢰: 의뢰 → 작업 중 → 도착. 도착하면 결과물 카드가 붙는다 */
  | { by: 'dept'; at: string; dept: Dept; state: 'sent' | 'working' | 'done'; ask: string; result?: Result; round?: number }
  | { by: 'typing'; at: string }
  /** 시안 D: 스타일리스트가 일을 가려 빈 칸만 되묻는 확인 카드. 보내면 done에 요약이 남는다 */
  | { by: 'confirm'; at: string; flow: FlowKey; prefill: Prefill; done?: string };

type Talk = { id: number; title: string; updated: string; unread?: boolean; room: number[]; msgs: Msg[] };

const TALKS: Talk[] = [
  { id: 6, title: '새 상담', updated: '방금', room: [], msgs: [] },
  {
    id: 5, title: '토요일 성수 데이트', updated: '방금', room: [],
    msgs: [
      { by: 'me', at: '15:02', text: '토요일 오후에 성수에서 데이트가 있어요. 너무 꾸민 티는 안 나게 입고 싶어요.' },
      { by: 'confirm', at: '15:02', flow: 'atelier', prefill: { scene: ['오후', '데이트'] } },
    ],
  },
  {
    id: 1, title: '내일 면접 코디', updated: '방금', unread: true, room: [13, 1, 33, 8],
    msgs: [
      { by: 'me', at: '13:58', text: '내일 면접이 있어요. 단정한데 너무 딱딱해 보이지는 않았으면 좋겠어요.', scene: ['면접', '오전', '실내'] },
      { by: 'stylist', at: '13:59', text: '실내 면접이면 밝은 상의에 짙은 하의로 단정함을 잡고, 소품으로 부드러움을 더하는 쪽을 권해 드려요. 아틀리에에 코디를 의뢰해 둘게요.' },
      { by: 'dept', at: '13:59', dept: 'atelier', state: 'done', ask: '면접 · 오전 · 단정하지만 부드럽게', round: 1,
        result: { type: 'look', title: '단정한 첫인상', ids: [13, 1, 3, 8], note: '라운드 티와 블랙 롱스커트로 선을 정리하고, 하트 귀걸이로 표정을 부드럽게 했어요.' } },
      { by: 'me', at: '14:20', text: '구두가 좀 높아서 오래 서 있기 힘들 것 같아요. 낮은 걸로 바꿔 주실 수 있어요?' },
      { by: 'stylist', at: '14:20', text: '네, 구두만 낮춰 달라고 아틀리에에 다시 전해 둘게요.' },
      { by: 'dept', at: '14:21', dept: 'atelier', state: 'done', ask: '구두만 낮은 굽으로', round: 2,
        result: { type: 'look', title: '편안한 첫인상', ids: [13, 1, 33, 8], note: '플랫 메리제인으로 바꿨어요. 스커트 길이와 둥근 앞코가 잘 어울려 단정함은 그대로예요.' } },
      { by: 'me', at: '14:30', text: '이 재킷 같이 걸치면 어때요? 살까 고민돼요.', task: 'private',
        attach: [{ kind: 'photo', label: '브라운 레더 재킷', src: '/local-assets/demo/jacket-leather.jpg' }, { kind: 'link', label: 'shop.example/jacket' }], product: '브라운 · M · 32만 원' },
      { by: 'dept', at: '14:31', dept: 'private', state: 'done', ask: '브라운 레더 재킷 · M · 32만 원',
        result: { type: 'verdict', title: '브라운 레더 재킷', src: '/local-assets/demo/jacket-leather.jpg', verdict: 'THINK', note: '레더 크롭 재킷이 이미 있어 쓰임이 겹쳐요. 면접처럼 단정한 자리에는 쓰기 어려워요.', ids: [106, 2, 1] } },
      { by: 'stylist', at: '14:40', text: '재킷은 이번에는 미루셔도 좋겠어요. 2차 코디를 입으신 모습으로 보여 드릴까요?', points: ['{{33}} 덕분에 오래 서 계셔도 편해요', '실내라면 겉옷 없이도 충분히 단정해요'], offer: { dept: 'studio', label: '착샷 의뢰하기' } },
      { by: 'me', at: '14:41', text: '네, 보여 주세요.', task: 'studio', taskOpts: '매장 모델 · 실내 · 오전', attach: [{ kind: 'look', label: 'Styling room 코디 4벌' }] },
      { by: 'dept', at: '14:41', dept: 'studio', state: 'working', ask: '2차 코디 · 매장 모델 · 실내 오전' },
    ],
  },
  {
    id: 2, title: '레그워머 맡기기', updated: '1시간 전', room: [],
    msgs: [
      { by: 'me', at: '12:40', text: '새로 산 레그워머 등록해 주세요.', task: 'pressing', product: '아이보리 · FREE · 한 쌍만', attach: [{ kind: 'photo', label: '원본 사진', src: '/local-assets/originals/legwarmer-ivory-support.webp' }] },
      { by: 'dept', at: '12:40', dept: 'pressing', state: 'done', ask: '아이보리 · FREE · 한 쌍만',
        result: { type: 'product', title: '도톰 부클 레그워머', src: '/local-assets/products/scarfleg-00000000-37-v1.png', note: '상품컷을 만들었어요. 정보를 확인하시면 진열해 드릴게요.' } },
      { by: 'stylist', at: '12:58', text: '레그워머가 준비됐어요. 색과 사이즈만 확인해 주세요.' },
    ],
  },
  {
    id: 3, title: '니트 보풀 관리', updated: '어제', room: [],
    msgs: [
      { by: 'me', at: '어제', text: '이 니트에 보풀이 자꾸 생겨요. 어떻게 관리하면 좋아요?', attach: [{ kind: 'item', label: SHORT[2] }] },
      { by: 'stylist', at: '어제', text: '골지 니트는 마찰이 많은 옆구리와 소매에 보풀이 잘 생겨요.', points: ['뒤집어서 세탁망에 넣어 울 코스로 세탁해요', '보풀은 당기지 말고 제거기로 결대로 밀어요', '가방 끈이 닿는 쪽은 번갈아 메 주세요'] },
    ],
  },
  {
    id: 4, title: '주말 전시회', updated: '11/23', room: [2, 1, 3, 8],
    msgs: [
      { by: 'me', at: '11/23', text: '이 니트로 코디해 주세요.', task: 'atelier', scene: ['주말', '전시회'], attach: [{ kind: 'item', label: SHORT[2] }] },
      { by: 'dept', at: '11/23', dept: 'atelier', state: 'done', ask: '아이보리 니트 · 주말 전시회', round: 1,
        result: { type: 'look', title: '갤러리 오후', ids: [2, 1, 3, 8], note: '아이보리 니트에 블랙 스커트로 대비를 줬어요.' } },
    ],
  },
];

/**
 * 입력 칸의 흐름. 위에서 아래로 「무엇을 할지 → 그 일에 필요한 것 → 하고 싶은 말」 순서로 조립한다.
 * 일마다 필요한 단계만 보이고(수선에는 상황이 없다), 꼭 필요한 단계가 차야 보낼 수 있다.
 */
type FlowKey = 'ask' | 'atelier' | 'studio' | 'private' | 'pressing' | 'repair';
type StepKind = 'scene' | 'base' | 'look' | 'source' | 'product' | 'shot' | 'mine';
type Flow = { label: string; hint: string; dept?: Dept; steps: { kind: StepKind; q: string; need?: boolean }[]; ph: string; send: string; textNeed?: boolean };
const FLOWS: Record<FlowKey, Flow> = {
  ask: { label: '물어보기', hint: '무엇이든', steps: [], ph: '무엇이든 물어보세요 (예: 이 니트 보풀은 어떻게 관리해요?)', send: '보내기', textNeed: true },
  atelier: { label: '코디 추천', hint: '무엇을 입을지', dept: 'atelier', ph: '바라는 점 (예: 너무 딱딱해 보이지 않게)', send: '코디 의뢰',
    steps: [{ kind: 'scene', q: '어떤 자리에 입으세요?', need: true }, { kind: 'base', q: '꼭 넣고 싶은 옷이 있나요?' }] },
  studio: { label: '착샷', hint: '입은 모습 보기', dept: 'studio', ph: '자세나 소품 메모 (선택)', send: '착샷 의뢰',
    steps: [{ kind: 'look', q: '어떤 코디를 입어 볼까요?', need: true }, { kind: 'shot', q: '어떻게 찍을까요?' }] },
  private: { label: '구매 판정', hint: '살까 말까', dept: 'private', ph: '고민되는 점 (예: 비슷한 재킷이 있는데 또 사도 될까요?)', send: '판정 의뢰',
    steps: [{ kind: 'source', q: '어떤 옷인가요?', need: true }, { kind: 'product', q: '고르신 옵션은요?' }] },
  pressing: { label: '새 옷 맡기기', hint: '옷장에 등록', dept: 'pressing', ph: '메모 (예: 아이보리 한 쌍만)', send: '맡기기',
    steps: [{ kind: 'source', q: '맡기실 옷의 사진이나 링크', need: true }, { kind: 'product', q: '사신 옵션은요?' }] },
  repair: { label: '수선', hint: '상품컷 다시 손질', dept: 'pressing', ph: '고칠 점 (예: 색이 실제보다 어두워요)', send: '수선 맡기기', textNeed: true,
    steps: [{ kind: 'mine', q: '어떤 옷을 손볼까요?', need: true }] },
};
const FLOW_KEYS = Object.keys(FLOWS) as FlowKey[];
const SCENES: [string, string[]][] = [
  ['언제', ['출근', '주말', '저녁', '여행', '오전', '오후']],
  ['어디서', ['실내', '야외', '면접', '전시회', '결혼식', '데이트']],
  ['분위기', ['단정하게', '편안하게', '화사하게', '차분하게']],
];
type Shot = { model: string; bg: string; time: string };
const SHOT: [keyof Shot, string, string[]][] = [
  ['model', '모델', ['매장 모델', '내 얼굴']], ['bg', '배경', ['스튜디오', '갤러리', '카페', '거리']], ['time', '시간대', ['배경에 맞게', '오전', '오후', '저녁']],
];
const SUGGEST = ['이 옷이랑 어울리는 신발은 뭐예요?', '내일 비 온대요. 뭘 입으면 좋을까요?', '요즘 제가 자주 입는 색은 뭐예요?'];
type Preset = { n: number; flow: FlowKey; look?: Attach; attach?: Attach[]; text?: string };

function Composer({ preset, roomLook, lastLook, items, onSend }: {
  preset: Preset; roomLook?: Attach; lastLook?: Attach; items: Record<number, ProtoItem>; onSend: (x: Extras & { text: string }) => void;
}) {
  const [flow, setFlow] = useState<FlowKey>(preset.flow);
  const [scene, setScene] = useState<string[]>([]);
  const [pick, setPick] = useState<Partial<Record<StepKind, Attach>>>(preset.look ? { look: preset.look } : {});
  const [link, setLink] = useState<string | null>(null);
  const [product, setProduct] = useState({ color: '', size: '', price: '' });
  const [shot, setShot] = useState<Shot>({ model: '매장 모델', bg: '스튜디오', time: '배경에 맞게' });
  const [attach, setAttach] = useState<Attach[]>(preset.attach ?? []);
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const f = FLOWS[flow];

  const filled = (k: StepKind) => k === 'scene' ? scene.length > 0 : k === 'product' ? !!(product.color || product.size || product.price) : k === 'shot' ? true : !!pick[k];
  const ready = f.steps.every(s => !s.need || filled(s.kind)) && (!f.textNeed || !!text.trim() || attach.length > 0);
  const choose = (k: StepKind, a?: Attach) => setPick(p => ({ ...p, [k]: a }));
  const toggle = (v: string) => setScene(xs => xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v]);
  const submit = () => {
    if (!ready) return;
    const has = (k: StepKind) => f.steps.some(s => s.kind === k);
    const prod = has('product') ? [product.color, product.size, product.price].filter(Boolean).join(' · ') : '';
    onSend({
      text: text.trim(), label: f.dept ? f.label : undefined, task: f.dept,
      scene: has('scene') && scene.length ? scene : undefined, product: prod || undefined,
      taskOpts: has('shot') ? [shot.model, shot.bg, shot.time === '배경에 맞게' ? '' : shot.time].filter(Boolean).join(' · ') : undefined,
      attach: [...f.steps.flatMap(s => pick[s.kind] ? [pick[s.kind]!] : []), ...(flow === 'ask' ? attach : [])],
    });
  };

  // 단계 하나의 고르는 칸
  const control = (k: StepKind) => {
    const one = (opts: (Attach | undefined | false)[]) => (
      <div className="opts">{opts.filter((a): a is Attach => !!a).map(a => (
        <button key={a.label} type="button" aria-pressed={pick[k]?.label === a.label} onClick={() => choose(k, pick[k]?.label === a.label ? undefined : a)}>
          {a.src && <img src={a.src} alt="" />}{a.label}
        </button>))}
      </div>
    );
    switch (k) {
      case 'scene': return (
        <div className="scene-rows">{SCENES.map(([g, vs]) => (
          <div key={g}><span>{g}</span>{vs.map(v => <button key={v} type="button" aria-pressed={scene.includes(v)} onClick={() => toggle(v)}>{v}</button>)}</div>
        ))}</div>
      );
      case 'base': return one([roomLook, { kind: 'item', label: SHORT[2], src: items[2]?.img }, { kind: 'item', label: '내 옷에서 고르기…' }]);
      case 'look': return one([roomLook, lastLook && { ...lastLook, label: '받은 코디 · ' + lastLook.label }, { kind: 'look', label: '룩북에서 고르기…' }]);
      case 'mine': return one([{ kind: 'item', label: SHORT[36], src: items[36]?.img }, { kind: 'item', label: '내 옷에서 고르기…' }]);
      case 'source': return (
        <div className="opts">
          <button type="button" aria-pressed={pick.source?.kind === 'photo'} onClick={() => choose('source', pick.source?.kind === 'photo' ? undefined : { kind: 'photo', label: '올린 사진', src: '/local-assets/demo/jacket-leather.jpg' })}>
            {pick.source?.kind === 'photo' ? <><img src={pick.source.src} alt="" />올린 사진</> : '이미지 올리기'}
          </button>
          {link === null
            ? <button type="button" aria-pressed={pick.source?.kind === 'link'} onClick={() => setLink(pick.source?.kind === 'link' ? pick.source.label : '')}>{pick.source?.kind === 'link' ? '↗ ' + pick.source.label : '링크 붙이기'}</button>
            : <input autoFocus className="link-input" value={link} placeholder="상품 주소를 붙여 넣어 주세요" onChange={e => setLink(e.target.value)}
                onBlur={() => { if (link.trim()) choose('source', { kind: 'link', label: link.trim() }); setLink(null); }} />}
        </div>
      );
      case 'product': return (
        <div className="product-row">
          <label>색<input value={product.color} onChange={e => setProduct(p => ({ ...p, color: e.target.value }))} placeholder="브라운" /></label>
          <label>사이즈<input value={product.size} onChange={e => setProduct(p => ({ ...p, size: e.target.value }))} placeholder="M" /></label>
          {flow === 'private' && <label>가격<input value={product.price} onChange={e => setProduct(p => ({ ...p, price: e.target.value }))} placeholder="32만 원" /></label>}
        </div>
      );
      case 'shot': return (
        <div className="shot-row">{SHOT.map(([key, label, vs]) => (
          <label key={key}>{label}<select value={shot[key]} onChange={e => setShot(s => ({ ...s, [key]: e.target.value }))}>{vs.map(v => <option key={v}>{v}</option>)}</select></label>
        ))}</div>
      );
    }
  };

  const extraOpts: Attach[] = [
    { kind: 'photo', label: '사진', src: '/local-assets/demo/skirt-check.jpg' }, { kind: 'link', label: 'shop.example/item' },
    { kind: 'item', label: SHORT[2], src: items[2]?.img }, ...(roomLook ? [roomLook] : []),
  ];
  const kindName = { photo: '이미지', link: '상품 링크', item: '내 옷', look: 'Styling room 코디' } as const;

  return (
    <form className="composer" onSubmit={e => { e.preventDefault(); submit(); }}>
      {/* 1. 무엇을 할지 */}
      <div className="flow-pick" role="radiogroup" aria-label="무엇을 도와드릴까요">
        {FLOW_KEYS.map(k => (
          <button key={k} type="button" role="radio" aria-checked={flow === k} onClick={() => setFlow(k)}>
            <b>{FLOWS[k].label}</b><small>{FLOWS[k].hint}</small>
          </button>
        ))}
      </div>
      <div className="composer-box">
        {/* 2. 그 일에 필요한 것: 고른 일의 단계만 차례로. 칸 높이는 고정이고 넘치면 이 안에서만 스크롤한다 */}
        <div className="steps-area">
          {f.steps.length > 0 ? (
            <ol className="steps">
              {f.steps.map((s, i) => (
                <li key={s.kind} data-done={filled(s.kind) || undefined}>
                  <p className="step-q"><span className="step-no">{filled(s.kind) ? '✓' : i + 1}</span>{s.q}{!s.need && <small>선택</small>}</p>
                  {control(s.kind)}
                </li>
              ))}
            </ol>
          ) : (
            <div className="suggest">
              <p className="eyebrow">이런 것도 물어보실 수 있어요</p>
              {SUGGEST.map(q => <button key={q} type="button" onClick={() => setText(q)}>{q}</button>)}
            </div>
          )}
        </div>
        {/* 3. 하고 싶은 말. 물어보기는 여기에 무엇이든 붙인다 */}
        {flow === 'ask' && attach.length > 0 && <ExtraTags x={{ attach }} onRemove={(_, i) => setAttach(xs => xs.filter((__, j) => j !== i))} />}
        <div className="say">
          {flow === 'ask' && (
            <div className="tool">
              <button type="button" className="plus" aria-expanded={more} aria-label="첨부" onClick={() => setMore(v => !v)}>＋</button>
              {more && (
                <div className="pop" role="menu">
                  {extraOpts.map(a => <button key={a.label} type="button" onClick={() => { setAttach(xs => [...xs, a]); setMore(false); }}>{kindName[a.kind]}</button>)}
                </div>
              )}
            </div>
          )}
          <textarea value={text} onChange={e => setText(e.target.value)} rows={flow === 'ask' ? 2 : 1} placeholder={f.ph}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
          <div className="say-send">
            {f.dept && <small>{DEPTS[f.dept].no} {DEPTS[f.dept].ko}로</small>}
            <button type="submit" className="button primary" disabled={!ready}>{f.send}</button>
          </div>
        </div>
      </div>
    </form>
  );
}


/** 답장 속 {{옷 id}}를 옷 칩으로 바꾼다 */
function Marked({ text, items }: { text: string; items: Record<number, ProtoItem> }) {
  return <>{text.split(/(\{\{-?\d+\}\})/).map((part, i) => {
    const m = part.match(/^\{\{(-?\d+)\}\}$/);
    if (!m) return part;
    const id = Number(m[1]);
    return <span key={i} className="chip">{items[id] && <img src={items[id].img} alt="" />}{SHORT[id] ?? items[id]?.name}</span>;
  })}</>;
}

/** 한 통에 붙은 옵션을 꼬리표로 보인다 (보낸 편지와 입력 중인 칸이 같은 모양) */
function ExtraTags({ x, onRemove }: { x: Extras; onRemove?: (k: keyof Extras, i?: number) => void }) {
  const del = (k: keyof Extras, i?: number) => onRemove && <button type="button" aria-label="빼기" onClick={() => onRemove(k, i)}>×</button>;
  const has = x.task || x.attach?.length || x.scene?.length || x.product;
  if (!has) return null;
  return (
    <div className="tags">
      {x.task && <span className="tag tag-task">{x.label ?? DEPTS[x.task].task}{x.taskOpts ? ` · ${x.taskOpts}` : ''}{del('task')}</span>}
      {x.attach?.map((a, i) => <span key={i} className={`tag tag-${a.kind}`}>{a.src && <img src={a.src} alt="" />}{a.label}{del('attach', i)}</span>)}
      {x.scene?.length ? <span className="tag tag-scene">{x.scene.join(' · ')}{del('scene')}</span> : null}
      {x.product && <span className="tag tag-product">{x.product}{del('product')}</span>}
    </div>
  );
}

function ResultCard({ r, round, items, onRoom }: { r: Result; round?: number; items: Record<number, ProtoItem>; onRoom: (ids: number[]) => void }) {
  return (
    <div className={`result result-${r.type}`}>
      <p className="result-label">{round ? `${round}차 · ` : ''}{r.title}</p>
      {r.type === 'look' && <div className="result-board">{r.ids.map(id => items[id] && <figure key={id}><img src={items[id].img} alt="" /><figcaption>{SHORT[id] ?? items[id].name}</figcaption></figure>)}</div>}
      {(r.type === 'photo' || r.type === 'product') && <div className="result-photo"><img src={r.src} alt="" /></div>}
      {r.type === 'verdict' && (
        <div className="result-verdict">
          <div className="result-photo"><img src={r.src} alt="" /><span className="verdict-stamp">{r.verdict}</span></div>
          <div><p className="eyebrow">겹치는 옷 · 함께 입을 옷</p><div className="pairs">{r.ids.map(id => items[id] && <img key={id} src={items[id].img} alt={SHORT[id]} title={SHORT[id]} />)}</div></div>
        </div>
      )}
      <p className="result-note">{r.note}</p>
      <div className="result-actions">
        {r.type === 'look' && <><button type="button" className="text-link" onClick={() => onRoom(r.ids)}>Styling room에 담기</button><button type="button" className="text-link">고쳐 주세요</button></>}
        {r.type === 'photo' && <button type="button" className="text-link">룩북에 저장</button>}
        {r.type === 'verdict' && <button type="button" className="text-link">Hold에 두기</button>}
        {r.type === 'product' && <><button type="button" className="text-link">정보 확인하고 진열</button><button type="button" className="text-link">다시 손질</button></>}
      </div>
    </div>
  );
}

/**
 * 시안 D: 사용자는 글로 편하게 말하고, 앱이 규칙으로 바로 일을 가려 스타일리스트의 확인 카드로 빈 칸만 되묻는다.
 * 앱 안에서는 AI를 부르지 않으므로(adr/0001) 분류는 낱말 규칙이고, 애매하면 그냥 물어보기로 둔다.
 */
function guessFlow(text: string, attach: Attach[]): FlowKey {
  if (/수선|다시 손질|손봐|색이 .*(어둡|밝)|상품컷.*(이상|다르)/.test(text)) return 'repair';
  if (/등록|맡길|맡겨|진열|새로 샀|샀어요/.test(text)) return 'pressing';
  if (/살까|사도 될|살지|구매|사려고|고민돼/.test(text) || attach.some(a => a.kind === 'link')) return 'private';
  if (/착샷|입은 모습|입혀|사진으로 보여/.test(text)) return 'studio';
  if (/코디|뭐 입|입을|입고 싶|차림|조합/.test(text)) return 'atelier';
  return 'ask';
}
type Prefill = { scene?: string[]; source?: Attach; product?: { color: string; size: string; price: string }; look?: Attach };
const COLORS = ['블랙', '화이트', '아이보리', '베이지', '브라운', '네이비', '그레이', '카키', '핑크', '차콜'];
function prefillFrom(text: string, attach: Attach[]): Prefill {
  const scene = SCENES.flatMap(([, vs]) => vs).filter(v => text.includes(v));
  const size = text.match(/\b(XS|S|M|L|XL|FREE|\d{2,3})\b/)?.[1] ?? '';
  const price = text.match(/(\d+(?:\.\d+)?\s*만\s*원)/)?.[1] ?? '';
  const color = COLORS.find(c => text.includes(c)) ?? '';
  const source = attach.find(a => a.kind === 'photo' || a.kind === 'link');
  const look = attach.find(a => a.kind === 'look');
  return { scene, source, look, product: color || size || price ? { color, size, price } : undefined };
}

/** 확인 카드 속 의뢰서: 앞서 고른 값이 채워진 채로 열리고, 빈 칸만 채우면 의뢰한다 */
function TaskForm({ flow: first, prefill, roomLook, lastLook, items, onSubmit, onPlain }: {
  flow: FlowKey; prefill: Prefill; roomLook?: Attach; lastLook?: Attach; items: Record<number, ProtoItem>;
  onSubmit: (x: Extras & { text: string }, summary: string) => void; onPlain: () => void;
}) {
  const [flow, setFlow] = useState<FlowKey>(first);
  const [scene, setScene] = useState<string[]>(prefill.scene ?? []);
  const [pick, setPick] = useState<Partial<Record<StepKind, Attach>>>({ ...(prefill.source ? { source: prefill.source } : {}), ...(prefill.look ? { look: prefill.look } : {}) });
  const [product, setProduct] = useState(prefill.product ?? { color: '', size: '', price: '' });
  const [shot, setShot] = useState<Shot>({ model: '매장 모델', bg: '스튜디오', time: '배경에 맞게' });
  const f = FLOWS[flow];
  const filled = (k: StepKind) => k === 'scene' ? scene.length > 0 : k === 'product' ? !!(product.color || product.size || product.price) : k === 'shot' ? true : !!pick[k];
  const ready = f.steps.every(s => !s.need || filled(s.kind));
  const choose = (k: StepKind, a?: Attach) => setPick(p => ({ ...p, [k]: a }));
  const has = (k: StepKind) => f.steps.some(s => s.kind === k);
  const submit = () => {
    const prod = has('product') ? [product.color, product.size, product.price].filter(Boolean).join(' · ') : '';
    const x: Extras & { text: string } = {
      text: '', label: f.label, task: f.dept, scene: has('scene') && scene.length ? scene : undefined, product: prod || undefined,
      taskOpts: has('shot') ? [shot.model, shot.bg, shot.time === '배경에 맞게' ? '' : shot.time].filter(Boolean).join(' · ') : undefined,
      attach: f.steps.flatMap(s => pick[s.kind] ? [pick[s.kind]!] : []),
    };
    onSubmit(x, [f.label, x.scene?.join(' · '), x.product, x.taskOpts, ...(x.attach ?? []).map(a => a.label)].filter(Boolean).join(' · '));
  };
  const one = (k: StepKind, opts: (Attach | undefined | false)[]) => (
    <div className="opts">{opts.filter((a): a is Attach => !!a).map(a => (
      <button key={a.label} type="button" aria-pressed={pick[k]?.label === a.label} onClick={() => choose(k, pick[k]?.label === a.label ? undefined : a)}>
        {a.src && <img src={a.src} alt="" />}{a.label}
      </button>))}
    </div>
  );
  const control = (k: StepKind) => {
    switch (k) {
      case 'scene': return <div className="scene-rows">{SCENES.map(([g, vs]) => <div key={g}><span>{g}</span>{vs.map(v => <button key={v} type="button" aria-pressed={scene.includes(v)} onClick={() => setScene(xs => xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v])}>{v}</button>)}</div>)}</div>;
      case 'base': return one(k, [roomLook, { kind: 'item', label: SHORT[2], src: items[2]?.img }, { kind: 'item', label: '내 옷에서 고르기…' }]);
      case 'look': return one(k, [roomLook, lastLook && { ...lastLook, label: '받은 코디 · ' + lastLook.label }, { kind: 'look', label: '룩북에서 고르기…' }]);
      case 'mine': return one(k, [{ kind: 'item', label: SHORT[36], src: items[36]?.img }, { kind: 'item', label: '내 옷에서 고르기…' }]);
      case 'source': return one(k, [pick.source, !pick.source && { kind: 'photo', label: '이미지 올리기', src: undefined }, !pick.source && { kind: 'link', label: '링크 붙이기' }]);
      case 'product': return (
        <div className="product-row">
          <label>색<input value={product.color} onChange={e => setProduct(p => ({ ...p, color: e.target.value }))} placeholder="브라운" /></label>
          <label>사이즈<input value={product.size} onChange={e => setProduct(p => ({ ...p, size: e.target.value }))} placeholder="M" /></label>
          {flow === 'private' && <label>가격<input value={product.price} onChange={e => setProduct(p => ({ ...p, price: e.target.value }))} placeholder="32만 원" /></label>}
        </div>
      );
      case 'shot': return <div className="shot-row">{SHOT.map(([key, label, vs]) => <label key={key}>{label}<select value={shot[key]} onChange={e => setShot(s => ({ ...s, [key]: e.target.value }))}>{vs.map(v => <option key={v}>{v}</option>)}</select></label>)}</div>;
    }
  };
  return (
    <div className="task-form">
      <ol className="steps">
        {f.steps.map((s, i) => (
          <li key={flow + s.kind} data-done={filled(s.kind) || undefined}>
            <p className="step-q"><span className="step-no">{filled(s.kind) ? '✓' : i + 1}</span>{s.q}{!s.need && <small>선택</small>}</p>
            {control(s.kind)}
          </li>
        ))}
      </ol>
      <div className="task-form-foot">
        <button type="button" className="button primary" disabled={!ready} onClick={submit}>{f.send}</button>
        <button type="button" className="text-link" onClick={onPlain}>말로만 답해 주세요</button>
        <label className="other-flow">다른 일이에요
          <select value={flow} onChange={e => setFlow(e.target.value as FlowKey)}>{FLOW_KEYS.filter(k => k !== 'ask').map(k => <option key={k} value={k}>{FLOWS[k].label}</option>)}</select>
        </label>
      </div>
    </div>
  );
}

/** 시안 D의 입력 칸: 글과 첨부만. 쓰는 동안 어떤 일로 알아들었는지 한 줄로 미리 보인다 */
function FreeInput({ items, roomLook, initial, initialText, onSend }: { items: Record<number, ProtoItem>; roomLook?: Attach; initial?: Attach[]; initialText?: string; onSend: (text: string, attach: Attach[]) => void }) {
  const [text, setText] = useState(initialText ?? '');
  const [attach, setAttach] = useState<Attach[]>(initial ?? []);
  const [more, setMore] = useState(false);
  const guess = text.trim() || attach.length ? guessFlow(text, attach) : null;
  const send = () => { if (!text.trim() && !attach.length) return; onSend(text.trim(), attach); setText(''); setAttach([]); };
  const opts: Attach[] = [
    { kind: 'photo', label: '사진', src: '/local-assets/demo/jacket-leather.jpg' }, { kind: 'link', label: 'shop.example/item' },
    { kind: 'item', label: SHORT[2], src: items[2]?.img }, ...(roomLook ? [roomLook] : []),
  ];
  const kindName = { photo: '이미지', link: '상품 링크', item: '내 옷', look: 'Styling room 코디' } as const;
  return (
    <form className="free-input" onSubmit={e => { e.preventDefault(); send(); }}>
      {attach.length > 0 && <ExtraTags x={{ attach }} onRemove={(_, i) => setAttach(xs => xs.filter((__, j) => j !== i))} />}
      <div className="free-box">
        <div className="tool">
          <button type="button" className="plus" aria-expanded={more} aria-label="첨부" onClick={() => setMore(v => !v)}>＋</button>
          {more && <div className="pop" role="menu">{opts.map(a => <button key={a.label} type="button" onClick={() => { setAttach(xs => [...xs, a]); setMore(false); }}>{kindName[a.kind]}</button>)}</div>}
        </div>
        <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder="편하게 말씀해 주세요. 필요한 건 스타일리스트가 다시 여쭤볼게요"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button type="submit" className="button primary" disabled={!text.trim() && !attach.length}>보내기</button>
      </div>
      <p className="free-guess" aria-live="polite">
        {guess && guess !== 'ask' ? <>「{FLOWS[guess].label}」으로 알아들었어요 · {DEPTS[FLOWS[guess].dept!].no} {DEPTS[FLOWS[guess].dept!].ko}</> : guess ? '스타일리스트가 말로 답해 드려요' : ' '}
      </p>
    </form>
  );
}

/** 새 상담 첫 화면: 스타일리스트가 먼저 인사하고 할 수 있는 일을 예시 문장과 함께 보인다 */
const WELCOME: { flow: FlowKey; ex: string }[] = [
  { flow: 'atelier', ex: '토요일 데이트에 뭐 입을까요?' },
  { flow: 'studio', ex: '이 코디 입은 모습이 보고 싶어요' },
  { flow: 'private', ex: '이 재킷 살까 말까 고민돼요' },
  { flow: 'pressing', ex: '새로 산 옷 등록해 주세요' },
  { flow: 'repair', ex: '상품컷 색이 실제보다 어두워요' },
  { flow: 'ask', ex: '니트 보풀은 어떻게 관리해요?' },
];
const GREETING = '어서 오세요. 오늘은 무엇을 도와드릴까요? 편하게 말씀해 주시면 필요한 것은 제가 다시 여쭤볼게요.';

export function Letters({ items, wardrobe, layout = 'bottom' }: { items: Record<number, ProtoItem>; wardrobe: Item[]; layout?: 'bottom' | 'column' | 'bench' | 'free' }) {
  const [talks, setTalks] = useState(TALKS);
  const [openId, setOpenId] = useState(layout === 'free' ? 6 : 1);
  const [roomOpen, setRoomOpen] = useState(false);
  // 입력 칸을 다른 곳(제안 버튼 · Styling room)에서 채워 열 때 쓴다. n이 바뀌면 입력 칸을 새로 그린다
  const [preset, setPreset] = useState<Preset>({ n: 0, flow: 'ask' });
  const feed = useRef<HTMLOListElement>(null);
  const talk = talks.find(t => t.id === openId)!;
  const byId = (id: number) => wardrobe.find(w => w.id === id);
  const roomItems = talk.room.map(byId).filter((x): x is Item => !!x);

  useEffect(() => { feed.current?.scrollTo({ top: feed.current.scrollHeight }); }, [openId, talk.msgs.length]);

  const patch = (f: (t: Talk) => Talk) => setTalks(ts => ts.map(t => t.id === openId ? f(t) : t));
  const open = (id: number) => { setOpenId(id); setTalks(ts => ts.map(t => t.id === id ? { ...t, unread: false } : t)); };
  const setRoom = (ids: number[]) => patch(t => ({ ...t, room: ids }));
  const now = () => new Date().toTimeString().slice(0, 5);
  const send = (x: Extras & { text: string }) => {
    const at = now();
    const me: Msg = { by: 'me', at, ...x };
    const next: Msg = x.task ? { by: 'dept', at, dept: x.task, state: 'sent', ask: [x.taskOpts, x.product, x.scene?.join(' · ')].filter(Boolean).join(' · ') || x.label || DEPTS[x.task].task } : { by: 'typing', at };
    patch(t => ({ ...t, updated: '방금', msgs: [...t.msgs.filter(m => m.by !== 'typing'), me, next] }));
    setPreset(p => ({ n: p.n + 1, flow: 'ask' }));
  };
  // 시안 D: 글을 받으면 규칙으로 일을 가린다. 정해진 일이면 확인 카드로 빈 칸을 되묻고, 아니면 말로 답한다
  const newTalk = () => {
    const id = Math.max(...talks.map(t => t.id)) + 1;
    setTalks(ts => [{ id, title: '새 상담', updated: '방금', room: [], msgs: [] }, ...ts]);
    setOpenId(id);
  };
  // 첫 화면의 카드: 정해진 일이면 인사와 확인 카드를 바로 띄우고, 물어보기면 예시 문장을 입력 칸에 넣는다
  const startFlow = (flow: FlowKey, ex: string) => flow === 'ask'
    ? setPreset(p => ({ n: p.n + 1, flow: 'ask', text: ex }))
    : patch(t => ({ ...t, msgs: [{ by: 'stylist', at: now(), text: GREETING }, { by: 'confirm', at: now(), flow, prefill: {} }] }));
  const sendFree = (text: string, attach: Attach[]) => {
    const at = now();
    const flow = guessFlow(text, attach);
    const next: Msg = flow === 'ask' ? { by: 'typing', at } : { by: 'confirm', at, flow, prefill: prefillFrom(text, attach) };
    patch(t => ({ ...t, updated: '방금', title: t.title === '새 상담' && text ? text.slice(0, 18) : t.title,
      msgs: [...(t.msgs.length ? [] : [{ by: 'stylist', at, text: GREETING } as Msg]), ...t.msgs.filter(m => m.by !== 'typing'), { by: 'me', at, text, attach }, next] }));
  };
  const confirmSubmit = (i: number, x: Extras & { text: string }, summary: string) => patch(t => ({
    ...t, msgs: [...t.msgs.map((m, j) => j === i && m.by === 'confirm' ? { ...m, done: summary } : m),
      { by: 'dept', at: now(), dept: x.task!, state: 'sent', ask: [x.scene?.join(' · '), x.product, x.taskOpts].filter(Boolean).join(' · ') || x.label || '' }],
  }));
  const confirmPlain = (i: number) => patch(t => ({ ...t, msgs: [...t.msgs.map((m, j) => j === i && m.by === 'confirm' ? { ...m, done: '말로 답해 드릴게요' } : m), { by: 'typing', at: now() }] }));
  const toRoom = (ids: number[]) => { setRoom(ids); setRoomOpen(true); };
  const roomLook: Attach | undefined = roomItems.length ? { kind: 'look', label: `Styling room 코디 ${roomItems.length}벌` } : undefined;
  // 의뢰 제안(스타일리스트 버튼 · Styling room): 시안 D에서는 확인 카드를 바로 띄우고, 다른 시안에서는 의뢰서를 그 일로 연다
  const accept = (dept: Dept) => layout === 'free'
    ? patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: `${DEPTS[dept].task} 부탁드려요.` }, { by: 'confirm', at: now(), flow: dept, prefill: { look: dept === 'studio' ? roomLook : undefined } }] }))
    : setPreset(p => ({ n: p.n + 1, flow: dept, look: dept === 'studio' ? roomLook : undefined }));
  const askWithRoom = () => roomLook && setPreset(p => ({ n: p.n + 1, flow: 'ask', attach: [roomLook] }));
  const lastLookMsg = [...talk.msgs].reverse().find((m): m is Extract<Msg, { by: 'dept' }> => m.by === 'dept' && m.result?.type === 'look');

  const composer = <Composer key={preset.n} preset={preset} roomLook={roomLook} items={items}
          lastLook={lastLookMsg?.result ? { kind: 'look', label: `${lastLookMsg.round ? lastLookMsg.round + '차 ' : ''}${lastLookMsg.result.title}` } : undefined} onSend={send} />;

  // 받은 결과물: 부서별로 묶고, 가장 최근에 받은 묶음이 위에 온다. 묶음 안도 최신 차수가 위
  const results = talk.msgs.flatMap((m, i) => m.by === 'dept' && m.result ? [{ i, r: m.result, round: m.round, dept: m.dept, at: m.at }] : []);
  const groups = DEPT_KEYS.map(d => ({ d, list: results.filter(x => x.dept === d).reverse() }))
    .filter(g => g.list.length).sort((a, b) => b.list[0].i - a.list[0].i);
  const resultList = groups.length ? groups.map(g => (
            <div key={g.d} className="result-group">
              <p className="group-head"><b>{DEPTS[g.d].no}</b> {DEPTS[g.d].ko}<small>{DEPTS[g.d].task} · {g.list.length}</small></p>
              <ul>
                {g.list.map(x => {
                  const pic = 'src' in x.r ? x.r.src : items[x.r.ids[0]]?.img;
                  return (
                    <li key={x.i}><button type="button" onClick={() => jump(x.i)}>
                      <span className="pic">{pic && <img src={pic} alt="" />}</span>
                      <span>{x.round ? `${x.round}차 ` : ''}{x.r.title}<small>{x.at}</small></span>
                    </button></li>
                  );
                })}
              </ul>
            </div>
          )) : <p className="muted small">아직 받은 결과물이 없어요.</p>;
  const room = (
        <section className="side-room">
          <div className="side-head"><p className="eyebrow">Styling room</p>{roomItems.length > 0 && <button type="button" className="quiet" onClick={() => setRoom([])}>비우기</button>}</div>
          <div className="room-stage">
            {roomItems.length ? <LookBoard items={roomItems} onOpen={it => setRoom(talk.room.filter(id => id !== it.id))} full /> : <p className="muted small">코디 카드의 「Styling room에 담기」로 옷을 담아 보세요.</p>}
          </div>
          {roomItems.length > 0 && <p className="room-hint">옷을 누르면 빠져요.</p>}
          <div className="room-actions">
            <button type="button" className="button" disabled={!roomItems.length} onClick={askWithRoom}>이 코디로 묻기</button>
            <button type="button" className="button" disabled={roomItems.length < 2} onClick={() => accept('studio')}>착샷 의뢰</button>
            <button type="button" className="button" disabled={roomItems.length < 2}>룩북에 저장</button>
          </div>
        </section>
  );
  const jump = (i: number) => feed.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <div className="consult" data-layout={layout}>
      {/* 상담 목록: 제목과 상태만 */}
      <nav className="consult-list" aria-label="상담 목록">
        <p className="eyebrow">Concierge</p>
        <button type="button" className="consult-new" onClick={newTalk}>+ 새 상담</button>
        <ul>
          {talks.map(t => {
            const busy = t.msgs.some(m => m.by === 'dept' && m.state !== 'done');
            return (
              <li key={t.id}>
                <button type="button" aria-current={t.id === openId || undefined} onClick={() => open(t.id)}>
                  <span>{t.title}</span>
                  <small>{busy ? '부서에서 준비 중' : t.updated}</small>
                  {t.unread && <i className="dot" aria-label="새 답장" />}
                  {busy && !t.unread && <i className="dot dot-busy" aria-label="준비 중" />}
                </button>
                {(layout === 'bench' || layout === 'free') && t.id === openId && <div className="list-results" aria-label="받은 결과물">{resultList}</div>}
              </li>
            );
          })}
        </ul>
      </nav>

      {/* 대화: 화면의 주인공 */}
      <main className="consult-chat">
        <header className="chat-head">
          <h1 className="serif">{talk.title}</h1>
          <span className="stylist-sign"><b>M</b> 담당 스타일리스트</span>
        </header>
        {layout === 'free' && talk.msgs.length === 0 && (
          <div className="welcome">
            <div className="msg msg-stylist"><div className="bubble"><p>{GREETING}</p></div></div>
            <ul className="welcome-cards">
              {WELCOME.map(w => (
                <li key={w.flow}><button type="button" onClick={() => startFlow(w.flow, w.ex)}>
                  <b>{FLOWS[w.flow].label}</b>
                  <span>「{w.ex}」</span>
                  <small>{FLOWS[w.flow].dept ? `${DEPTS[FLOWS[w.flow].dept!].no} ${DEPTS[FLOWS[w.flow].dept!].ko}` : '스타일리스트가 바로 답해요'}</small>
                </button></li>
              ))}
            </ul>
          </div>
        )}
        <ol ref={feed} className="chat-feed" hidden={layout === 'free' && talk.msgs.length === 0}>
          {talk.msgs.map((m, i) => (
            <li key={i} data-i={i} className={`msg msg-${m.by}`}>
              {m.by === 'me' && (
                <div className="bubble">
                  <ExtraTags x={m} />
                  {m.text && <p>{m.text}</p>}
                  <time>{m.at}</time>
                </div>
              )}
              {m.by === 'stylist' && (
                <div className="bubble">
                  <p><Marked text={m.text} items={items} /></p>
                  {m.points && <ul>{m.points.map((p, j) => <li key={j}><Marked text={p} items={items} /></li>)}</ul>}
                  {m.offer && <button type="button" className="button offer" onClick={() => accept(m.offer!.dept)}>{m.offer.label} → {DEPTS[m.offer.dept].ko}</button>}
                  <time>{m.at}</time>
                </div>
              )}
              {m.by === 'dept' && (
                <div className="dispatch" data-state={m.state}>
                  <p className="dispatch-line">
                    <img src={`/interiors/concierge-room-${m.dept}-${m.state === 'done' ? 'idle' : 'work-back'}-v1.webp`} alt="" />
                    <span><b>{DEPTS[m.dept].no} {DEPTS[m.dept].ko}</b>{m.state === 'done' ? '에서 도착했어요' : m.state === 'working' ? `에서 ${DEPTS[m.dept].staff}가 준비하고 있어요` : '에 의뢰했어요'}<small>{m.ask}</small></span>
                    <time>{m.at}</time>
                  </p>
                  {m.result && <ResultCard r={m.result} round={m.round} items={items} onRoom={layout === 'free' ? toRoom : setRoom} />}
                </div>
              )}
              {m.by === 'confirm' && (
                <div className="bubble confirm">
                  <p>{FLOWS[m.flow].label}{m.flow === 'studio' ? '을' : '으로'} {DEPTS[FLOWS[m.flow].dept!].no} {DEPTS[FLOWS[m.flow].dept!].ko}에 맡겨 드릴게요. {m.done ? '' : '비어 있는 것만 알려 주세요.'}</p>
                  {m.done
                    ? <p className="confirm-done">✓ {m.done}</p>
                    : <TaskForm flow={m.flow} prefill={m.prefill} roomLook={roomLook} items={items}
                        lastLook={lastLookMsg?.result ? { kind: 'look', label: `${lastLookMsg.round ? lastLookMsg.round + '차 ' : ''}${lastLookMsg.result.title}` } : undefined}
                        onSubmit={(x, sum) => confirmSubmit(i, x, sum)} onPlain={() => confirmPlain(i)} />}
                  <time>{m.at}</time>
                </div>
              )}
              {m.by === 'typing' && <p className="typing">스타일리스트가 답장을 쓰고 있어요<span>···</span></p>}
            </li>
          ))}
        </ol>

        {layout === 'bottom' && composer}
        {layout === 'free' && <FreeInput key={`${openId}-${preset.n}`} initial={preset.attach} initialText={preset.text} items={items} roomLook={roomLook} onSend={sendFree} />}
        {/* 시안 D: Styling room은 오른쪽 끝 서랍. 평소에는 접혀 있고 「담기」를 누르면 열린다 */}
        {layout === 'free' && (
          <>
            <button type="button" className="drawer-tab" aria-expanded={roomOpen} onClick={() => setRoomOpen(v => !v)}>Styling room{roomItems.length ? ` · ${roomItems.length}` : ''}</button>
            {roomOpen && <div className="drawer">{room}</div>}
          </>
        )}
      </main>
      {layout === 'column' && <section className="consult-compose" aria-label="의뢰서"><p className="eyebrow">새로 부탁하기</p>{composer}</section>}

      {/* 시안 C: 오른쪽 한 칸이 작업대. 위에 Styling room, 아래에 의뢰서 */}
      {layout === 'bench' && (
        <aside className="consult-bench" aria-label="작업대">
          {room}
          <section className="consult-compose" aria-label="의뢰서"><p className="eyebrow">새로 부탁하기</p>{composer}</section>
        </aside>
      )}

      {/* 오른쪽: Styling room(이 상담에서 맞춰 보는 코디)과 받은 결과물 */}
      {layout !== 'bench' && layout !== 'free' && <aside className="consult-side" aria-label="이 상담">
        {room}
        <section className="side-results">
          <p className="eyebrow">받은 결과물</p>
          {resultList}
        </section>
      </aside>}
    </div>
  );
}
