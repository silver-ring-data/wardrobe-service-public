'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Look } from '@/app/actions';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { askConcierge } from '@/lib/consult-return';
import { todayKst } from '@/lib/look-days';
import { markTour, STORY, tourMark, TOUR_EVENT, type StoryStep, type TourHint, type TourNews } from '@/lib/tour';
import type { Item } from '@/lib/wardrobe';
import { NAV } from './PageFade';
import { askConfirm } from './ConfirmDialog';
import { CHAPTERS, MORE, PATHS, PLACES, SPOTS, type Chapter } from './tour-spots';
import { tourAdd, tourHang } from './tour-story';
import { TourIcon, TourSpot } from './TourSpot';

const STEPS: Record<StoryStep, { in: Chapter; title: string; body: string }> = {
  start: { in: 'add', title: '새로 산 트렌치코트를 걸어 볼게요', body: '「옷 추가」를 눌러 주세요.' },
  adding: { in: 'add', title: '사진 한 장이면 돼요', body: '「예시 · 베이지 트렌치코트」를 골라 주세요.' },
  made: { in: 'add', title: '상품컷이 완성됐어요', body: '결과 아래의 「구매한 옷으로 진열」을 누르시면 옷장에 걸려요.' },
  added: { in: 'hang', title: '맨 앞의 트렌치코트를 눌러 보세요', body: '옷의 정보가 아래쪽에서 올라와요.' },
  picked: { in: 'hang', title: '이 옷으로 코디를 맡겨 볼게요', body: '오른쪽 Styling room에서 옷을 조합해 보실 수 있어요. 이번에는 맨 아래의 「코디 추천」을 눌러 주세요.' },
  styling: { in: 'style', title: '내일 입을 코디를 부탁해 보세요', body: '「입을 날이 있어요」를 눌러 주세요.' },
  look: { in: 'style', title: '코디가 도착했어요', body: '결과 아래의 「착용컷 만들기」를 눌러 주세요.' },
  shooting: { in: 'shoot', title: '어떻게 찍을지 골라 주세요', body: '배경 · 모델 · 포즈를 고르고 「이렇게 찍어 주세요」를 눌러 주세요.' },
  photo: { in: 'shoot', title: '착용컷이 도착했어요', body: '입을 날을 정해 두셔서 바로 달력에 거실 수 있어요. 사진 아래의 「달력에 걸기」를 눌러 주세요.' },
  hung: { in: 'gallery', title: '벽에 걸린 달력을 펼쳐 보세요', body: '입으실 날에 방금 고른 코디가 걸려 있어요.' },
  opened: { in: 'gallery', title: '새 옷 한 벌이 달력까지 왔어요', body: '이제 입으실 날에 달력만 펼쳐 보시면 돼요.' },
};
/** 한 단계 안에서 손대는 곳마다 다음에 누를 것 하나 */
const HINTS: Record<TourHint, string> = {
  sheet: '아래쪽 정보 창에서 「Styling room에 담기」를 눌러 주세요.',
  date: '날짜는 「내일」을 골라 주세요.',
  plan: '일정은 「친구와 공원 산책」을 골라 주세요.',
  chosen: '「다 골랐어요」를 눌러 주세요.',
  shotBg: '「촬영 배경」은 「카페」 「도심 거리」 「공원」 가운데 마음에 드는 곳을 골라 주세요.',
  shotFace: '「모델」 탭에서 얼굴 사진 「귀염」을 골라 주세요.',
  shotBody: '「모델」 탭에서 체형은 「표준 체형」을 골라 주세요.',
  shotPose: '「포즈」 탭에서 「자연스럽게 서기」를 골라 주세요.',
  shotDone: '다 고르셨어요. 「이렇게 찍어 주세요」를 눌러 주세요.',
};
/** 컨시어지가 묻는 칸마다 다음에 누를 것 하나. 여기 없는 칸은 그 단계의 말을 그대로 둔다 */
const ASKS: Record<string, string> = {
  info: '옷 정보는 사진을 보고 채워 드려요. 「정보 입력 건너뛰기」를 눌러 주세요.',
  base: '담아 오신 트렌치코트를 넣을게요. 「이대로 정할게요」를 눌러 주세요.',
  fill: '나머지 옷도 골라 드릴게요. 「채우기」를 눌러 주세요.',
  fillMore: '「옷장 옷으로만」을 누르시면 옷장 안에서 골라 드려요.',
  tint: '색 조합을 직접 고르시려면 「예」, 맡기시려면 「알아서 골라 주세요」를 눌러 주세요.',
  tintMore: '마음에 드는 조합을 고르고 「이 색으로 할게요」를 눌러 주세요.',
  etc: '따로 요청하실 것이 없으면 「없어요」를 눌러 주세요.',
  confirm: '내용을 확인하시고 「맡기기」를 눌러 주세요.',
};
const HINT_AT: Record<TourHint, StoryStep> = { sheet: 'added', date: 'styling', plan: 'styling', chosen: 'styling', shotBg: 'shooting', shotFace: 'shooting', shotBody: 'shooting', shotPose: 'shooting', shotDone: 'shooting' };
/** 이 단계에 닿으면 앞으로 돌아가지 않는다. 사이의 단계는 상담을 그만두면 되돌아간다 */
const KEEP = new Set<StoryStep>(['added', 'picked', 'look', 'hung', 'opened']);
const at = (s: StoryStep) => STORY.indexOf(s);
/** 다음 장이 다른 화면이면 카드의 버튼으로 모신다 */
const MOVE: Record<string, { title: string; body: string; go: string }> = {
  '/tour/wardrobe': { title: '옷장에 걸어 두었어요', body: '2층에 걸린 모습을 보러 가 볼까요?', go: '옷장으로' },
  '/tour/lookbook': { title: '옥상 갤러리에 걸어 두었어요', body: '잘 걸렸는지 보러 가 볼까요?', go: '갤러리로' },
  '/tour/ai': { title: '하시던 상담이 남아 있어요', body: '1층으로 돌아가 이어서 해 보세요.', go: '1층으로' },
};

/** 매장 안내: 새 옷 한 벌을 따라간다. 장마다 처음 한 번 쓰는 기능을 소개하고(TourSpot), 이어서 지금 할 일 하나를 카드로 말한다 */
export function TourGuide({ fresh, look }: { fresh: Item; look: Look }) {
  const path = usePathname(), router = useRouter();
  const [story, setStory] = useState<{ kept: StoryStep; now: StoryStep; busy: boolean; day: boolean; ask?: string; browse: boolean }>({ kept: 'start', now: 'start', busy: false, day: true, browse: false });
  const [hint, setHint] = useState<TourHint | null>(null);
  const [more, setMore] = useState(false);
  const [told, setTold] = useState<Chapter[]>(() => {
    // 이미 본 소개는 새로고침해도 다시 열지 않는다. 소개 창은 처음에 비어 있어 서버가 그린 화면과 어긋나지 않는다
    const m = tourMark();
    return m.over ? [...CHAPTERS] : CHAPTERS.filter(c => m.told?.includes(c));
  });
  useEffect(() => {
    const on = (e: Event) => {
      const n = (e as CustomEvent<TourNews>).detail;
      if ('hint' in n) return setHint(n.hint);
      setStory(s => {
        if ('picked' in n) {
          const mine = readLS<Item[]>(KEYS.userItems, []).map(it => it.id);
          return s.kept === 'added' && n.picked.some(id => mine.includes(id)) ? { ...s, kept: 'picked' } : s;
        }
        // 옷을 걸기 전에 다른 일을 눌러 본 것은 이야기로 치지 않는다
        if (at(s.kept) < at('added') && at(n.step) > at('added')) return { ...s, now: 'start', busy: false, ask: undefined };
        return { kept: KEEP.has(n.step) && at(n.step) > at(s.kept) ? n.step : s.kept, now: n.step, busy: !!n.busy, day: n.day ?? s.day, ask: n.ask, browse: !!n.browse };
      });
    };
    window.addEventListener(TOUR_EVENT, on);
    return () => window.removeEventListener(TOUR_EVENT, on);
  }, []);
  const step = at(story.now) > at(story.kept) ? story.now : story.kept;
  const chapter = STEPS[step].in, here = path === PATHS[chapter];
  const telling = here && !told.includes(chapter);
  // 마친 뒤 뒤로 가기나 새로고침으로 안내 화면에 돌아오면 입구로 보낸다
  useEffect(() => { if (tourMark().over) router.replace('/', { transitionTypes: NAV }); }, [path, router]);
  // 지금 누를 것을 CSS가 옅게 짚는다 (tour.css)
  useEffect(() => {
    document.body.dataset.tour = telling ? 'intro' : step;
    return () => { delete document.body.dataset.tour; };
  }, [step, telling]);
  const busy = here && story.busy && step === story.now;
  const said = !here ? (step === 'start' ? { title: '매장 안내를 이어 드릴게요', body: '1층에서 새 옷을 거는 것부터 해 보세요.' } : MOVE[PATHS[chapter]])
    : busy ? { title: '잘 맡아 두었어요', body: chapter === 'add' ? '지금은 예시라 금방 보여 드려요. 실제로는 작업실이 열려 있을 때 만들어 드려서 시간이 조금 걸려요. 다 되면 위쪽 벨에 숫자가 떠요.' : '곧 예시 결과를 전해 드릴게요.' }
    : hint && HINT_AT[hint] === step ? { title: hint === 'sheet' ? '이 옷으로 코디해 볼까요?' : STEPS[step].title, body: HINTS[hint] }
    : step === 'adding' && story.ask === 'confirm' ? { title: STEPS.adding.title, body: '프레싱 룸은 사진으로 상품컷을 만드는 작업실이에요. 내용을 확인하시고 「맡기기」를 눌러 주세요.' }
    : step === story.now && story.ask && ASKS[story.ask] ? { title: story.browse ? '트렌치코트에 어울리는 옷을 찾아볼게요' : STEPS[step].title, body: ASKS[story.ask] }
    : step === 'photo' && !story.day ? { title: STEPS.photo.title, body: '사진 아래의 「갤러리에 저장」을 누르시면 룩북에 실려요.' }
    : step === 'hung' && !story.day ? { title: STEPS.hung.title, body: '펼치신 뒤 내일 칸을 누르고, 「갤러리에서 고르기」에서 방금 저장한 룩을 골라 보세요.' }
    : step === 'opened' && !story.day ? { title: '날마다 입을 옷을 걸어 둘 수 있어요', body: STEPS.opened.body }
    : STEPS[step];
  // 카드가 「」로 말한 버튼을 화면에서 찾아 짚는다. 옷장에서는 맨 앞의 옷을 짚는다
  const first = here && step === 'added' && !hint;
  useEffect(() => {
    if (telling || !here) return;
    const names = [...said.body.matchAll(/「([^」]+)」/g)].map(m => m[1]);
    const mark = () => {
      const now = new Set<Element>();
      if (first) { const it = document.querySelector('.interior-room [data-item]'); if (it) now.add(it); }
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('.chat-feed .quick:not([data-past]) button:not(:disabled, [data-next], [aria-pressed=true], .tour-sample, .shot-opt *)')].filter(b => b.checkVisibility());
      for (const n of names) {
        const hit = buttons.findLast(b => b.textContent?.trim() === n) ?? buttons.findLast(b => b.textContent?.includes(n));
        if (hit) now.add(hit);
      }
      document.querySelectorAll('[data-tour-here]').forEach(el => { if (!now.has(el)) el.removeAttribute('data-tour-here'); });
      now.forEach(el => el.setAttribute('data-tour-here', ''));
    };
    mark();
    const timer = setInterval(mark, 400); // 답장이 이어지며 버튼이 새로 그려진다
    return () => { clearInterval(timer); document.querySelectorAll('[data-tour-here]').forEach(el => el.removeAttribute('data-tour-here')); };
  }, [said.body, telling, here, first]);
  /** 건너뛰기: 이 장의 일을 해 둔 것으로 치고 다음 장으로 간다 */
  const skip = () => {
    if (chapter === 'add') tourAdd(fresh);
    else if (chapter === 'hang') {
      // 직접 담은 것처럼 Styling room에도 넣어 둔다. 이미 담은 옷이 있으면 그대로 둔다
      const ids = readLS<number[]>(KEYS.selection, []);
      const next = ids.length ? ids : [(readLS<Item[]>(KEYS.userItems, [])[0] ?? fresh).id];
      writeLS(KEYS.selection, next);
      askConcierge({ flow: 'atelier', ids: next });
    }
    // 코디를 건너뛰면 예시 룩으로 착용컷을 이어 간다
    else if (chapter === 'style') return askConcierge({ flow: 'studio', ids: look.item_ids, title: look.title });
    else tourHang(look, { date: new Date(Date.parse(todayKst()) + 86_400_000).toISOString().slice(0, 10) });
    const next = CHAPTERS[CHAPTERS.indexOf(chapter) + 1];
    router.push(PATHS[next], { transitionTypes: NAV });
  };
  const finish = () => { markTour({ over: true }); router.push('/', { transitionTypes: NAV }); };
  const leave = async () => {
    const ok = await askConfirm({ title: '매장 안내를 마칠까요?', body: '지금까지 해 보신 것은 예시라 남지 않아요.\n안내는 입구의 「매장 안내」에서 처음부터 다시 받으실 수 있어요.', confirm: '안내 마치기', cancel: '계속 보기', tour: true });
    if (ok) finish();
  };
  return <>
    {telling && <TourSpot key={chapter} spots={SPOTS[chapter]} place={PLACES[chapter]} onEnd={() => { markTour({ told: [...new Set([...told, chapter])] }); setTold(t => (t.includes(chapter) ? t : [...t, chapter])); }} />}
    {more && <TourSpot spots={MORE} place="안내를 마치며" go="안내 마치기" onEnd={finish} />}
    <aside className="tour-card" aria-label="매장 안내">
      <span className="tour-face" aria-hidden />
      <div className="tour-said">
        <div role="status">
          <small><span className="tour-mark">Concierge</span>{CHAPTERS.indexOf(chapter) + 1} / {CHAPTERS.length} · {PLACES[chapter]}</small>
          <strong>{said.title}</strong>
          <p>{said.body}</p>
        </div>
      </div>
      <div className="tour-more">
          {here && <TourIcon label="화면 소개 다시 보기" d="M5 12a7 7 0 1 0 2.2-5.1M7 3.5v3.6h3.6" onClick={() => setTold(t => t.filter(c => c !== chapter))} />}
          {here && chapter !== 'gallery' && !busy && <TourIcon label="이 장 건너뛰기" word="SKIP" d="M6 6l7 6-7 6zM17 6v12" onClick={skip} />}
          <TourIcon label="안내 종료" d="M6 6l12 12M18 6L6 18" onClick={() => void leave()} />
      </div>
      {(!here || step === 'opened') && <div className="tour-go">
        {!here ? <Link transitionTypes={NAV} className="button primary" href={PATHS[chapter]}>{MOVE[PATHS[chapter]].go}</Link>
          : <button type="button" className="button primary" onClick={() => setMore(true)}>더 할 수 있는 일</button>}
      </div>}
    </aside>
  </>;
}
