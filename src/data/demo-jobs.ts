// 로컬 모드(Supabase 키 없음) 개발 서버에서만 쓰는 컨시어지 예시 요청. 화면 배치를 확인하는 용도이며 저장·처리는 되지 않는다.
// 옷 id와 사진은 src/data/seed-items.json을 따른다.
import type { AiStatus, JobView } from '@/app/ai-job-actions';

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const local = (path: string) => '/local-assets/' + path;

type Seed = Omit<JobView, 'image' | 'error' | 'result' | 'updated_at'> & Partial<Pick<JobView, 'error' | 'result' | 'updated_at'>>;
const job = (j: Seed): JobView => ({ image: null, error: '', result: null, updated_at: j.created_at, ...j });

// 장면(/ai?demo=): 기본은 20초마다 진행 · busy = 방마다 준비·대기가 쌓인 상태로 멈춤 · away = AI 연결 꺼짐 · guest = 구경 모드 · empty = 요청 없음
export const demoStatus = (scene?: string): AiStatus => ({ enabled: scene !== 'away', worker_seen_at: scene === 'away' ? null : ago(0), inbox: 0, owner: scene !== 'guest' });

// 흐름을 볼 수 있게 20초마다 한 건씩 진행시킨다 (한 번에 한 건만 준비한다). 세 단계를 돌면 처음으로 돌아간다
const STEP_MS = 20_000;
const startedAt = Date.now();

export function demoJobs(scene?: string): JobView[] {
  if (scene === 'empty') return [];
  const phase = scene === 'busy' ? 0 : Math.floor((Date.now() - startedAt) / STEP_MS) % 3;
  // n번째 단계에 준비를 시작하는 요청: 그 전에는 접수, 그 뒤에는 완료
  const moving = (turn: number, j: Seed, result: Record<string, unknown>): JobView => {
    const status = phase < turn ? 'pending' : phase === turn ? 'running' : 'done';
    return job({ ...j, status, updated_at: status === 'pending' ? j.created_at : ago(0), result: status === 'done' ? result : null });
  };
  return [
    moving(0, { id: 38, kind: 'outfit', status: 'pending', created_at: ago(14), input: { request: '비 오는 날 출근 코디', base_ids: [10] } }, { looks: [
      { title: '비 오는 월요일', item_ids: [10, 13, 3], reason: '젖어도 티가 덜 나는 짙은 하의에 단정한 상의를 맞췄습니다.' },
    ] }),
    moving(1, { id: 41, kind: 'outfit', status: 'pending', created_at: ago(3), input: { request: '주말 전시회에 갈 코디', base_ids: [2] } }, { looks: [
      { title: '전시회의 오후', item_ids: [2, 1, 3], reason: '밝은 상의와 검은 스커트로 차분하게 맞췄습니다.' },
    ] }),
    moving(2, { id: 43, kind: 'look_image', status: 'pending', created_at: ago(1), input: { title: '아이보리 니트와 블랙 스커트', item_ids: [2, 1, 3], model: 'face', face: { style: 'pure' }, hair: 'half', background: 'cafe', time: 'sunset', memo: '가방은 어깨에 메고, 걷는 듯한 자세로 부탁드려요' } }, {}),
    // 룩북 코디 상담 (outfit, mode: 'review'): 원래 룩의 옷과 질문, 바꾼 코디 3개
    job({ id: 62, kind: 'outfit', status: 'done', created_at: ago(70), updated_at: ago(62), input: { mode: 'review', look_id: '00000000-0000-0000-0000-000000000062', title: '첫 출근 코디', item_ids: [13, 2, 3], request: '신발을 바꾸면 더 가벼워 보일까요?' }, result: { looks: [
      { title: '신발을 플랫으로', item_ids: [13, 2, 77], reason: '굽이 낮은 신발로 바꾸시면 걸음이 가벼워 보여요. 색은 그대로라 단정함은 남아요.' },
      { title: '가방을 작게', item_ids: [13, 2, 3, -1033], reason: '작은 가방을 더하시면 시선이 위로 올라가 전체가 가벼워 보여요.' },
      // 예시 옷(옷장에 없는 옷)이 든 코디: 글자만 보인다
      { title: '벨트로 허리선을', item_ids: [13, 2, 3], extras: [{ slot: '벨트', name: '짙은 갈색 2cm 가죽 벨트' }], reason: '가는 가죽 벨트를 더하시면 허리선이 살아나 비율이 좋아 보여요.' },
    ] } }),
    // 찜 준비: 비교에서 고르지 않은 후보(카키 울 벨트 재킷)를 상품컷으로 만드는 중
    job({ id: 63, kind: 'purchase', status: 'pending', created_at: ago(2), src: local('demo/jacket-wool.jpg'), input: { mode: 'hold', name: '카키 울 벨트 재킷', from_job: 29, from_option: 0 } }),
    // 다시 요청 필요
    job({ id: 36, kind: 'look_image', status: 'failed', created_at: ago(60), updated_at: ago(45), error: '착용컷 생성 시간이 초과되었습니다.', input: { past: [{ at: ago(55), again: ago(50), failed: true, how: 'fresh', fix: '소매를 걷은 모습으로', result: {}, error: '준비하던 중 작업이 멈춰 마치지 못했어요. 다시 맡겨 주세요.' }], title: '스트라이프 셔츠와 와이드 팬츠', item_ids: [7, 10, 3] } }),
    // 완료
    // 완료된 착용컷: 인화한 사진 모양을 확인하는 용도 (사진은 public/local-assets/demo, git에 넣지 않는다)
    job({ id: 34, kind: 'look_image', status: 'done', created_at: ago(40), updated_at: ago(25), input: { title: '리본 블라우스와 네이비 스커트', item_ids: [29, -1018, -1037] },
      result: { image: local('demo/shot-ribbon.jpg'), comment: '체크 리본 블라우스에 짙은 스커트를 맞추고 흰 가방으로 밝게 마무리했습니다.' } }),
    job({ id: 31, kind: 'outfit', status: 'done', created_at: ago(300), updated_at: ago(280), input: { request: '아이보리 니트로 주말 코디. 오래 걸어도 편하게', base_ids: [2] }, result: { looks: [
      { title: '갤러리 오후', item_ids: [2, 1, 3, 8], reason: '아이보리 니트에 블랙 스커트로 대비를 주고 실버 링으로 마무리했습니다. 굽이 있는 펌프스가 전체 비율을 정리합니다.',
        fits: [{ want: '주말 나들이', fit: 'yes', why: '롱스커트와 하트 귀걸이가 꾸민 듯 편안한 주말 분위기를 내요.' }, { want: '오래 걸어도 편하게', fit: 'no', why: '{{3}}의 굽이 높아 오래 걷기에는 불편해요.' }] },
      { title: '느슨한 산책', best: true, item_ids: [2, 10, 24], reason: '와이드 팬츠로 힘을 빼고 큰 가방으로 주말 분위기를 더했습니다.',
        fits: [{ want: '주말 나들이', fit: 'yes', why: '와이드 팬츠와 백팩이라 가볍게 나서기 좋아요.' }, { want: '오래 걸어도 편하게', fit: 'maybe', why: '하의와 가방은 편하지만 신발을 정하지 않아 확인이 필요해요.' }] },
      { title: '단정한 주말', item_ids: [2, 14, 3], reason: '아이보리 니트의 부드러운 인상에 짙은 하의로 무게를 잡았습니다. 굽이 있는 신발이라 늦은 약속까지 그대로 이어집니다.',
        fits: [{ want: '주말 나들이', fit: 'maybe', why: '짙은 하의와 펌프스라 나들이보다 저녁 약속에 가까워요.' }, { want: '오래 걸어도 편하게', fit: 'no', why: '{{3}}의 굽이 높아 오래 걷기에는 불편해요.' }] },
    ] } }),
    job({ id: 27, kind: 'outfit', status: 'done', created_at: ago(1500), updated_at: ago(1480), input: { request: '첫 출근 코디', base_ids: [13] }, result: { looks: [
      { title: '단정한 첫인상', item_ids: [13, 14, 3], reason: '단정한 상의에 짙은 하의로 무게를 잡았습니다.' },
    ] } }),
    job({ id: 22, kind: 'outfit', status: 'done', created_at: ago(4400), updated_at: ago(4380), input: { request: '저녁 약속 코디', base_ids: [56] }, result: { looks: [
      { title: '저녁의 원피스', item_ids: [56, 3, 8], reason: '원피스 한 벌에 굽과 주얼리만 더했습니다.' },
    ] } }),
    job({ id: 19, kind: 'outfit', status: 'done', created_at: ago(7000), updated_at: ago(6990), input: { request: '가벼운 주말 코디', base_ids: [7] }, result: { looks: [
      { title: '셔츠 한 장', item_ids: [7, 10], reason: '셔츠와 와이드 팬츠로 가볍게 맞췄습니다.' },
    ] } }),
    job({ id: 33, kind: 'purchase', status: 'done', created_at: ago(500), updated_at: ago(470), src: local('demo/skirt-check.jpg'), input: { name: '핑크 체크 플레어 미니스커트' }, result: {
      name: '핑크 체크 플레어 미니스커트', seg: 'bottom', subtype: '', verdict: 'think', headline: '예쁘지만 겹침은 있어요',
      reason: '밝은 색 미니스커트와 겨울용 미니스커트가 이미 있어요. 아이보리 상의와는 잘 어울려서 코디는 충분해요. 지금 가진 것보다 도톰한 겨울용이 필요할 때만 사는 걸 추천해요.',
      duplicates: [
        { id: -1013, level: 'similar', why: '밝은 색의 가을·겨울용 A라인 미니라 활용이 겹쳐요.' },
        { id: -1001, level: 'similar', why: '가을·겨울용 A라인 미니인 점은 같고, 색과 소재(코듀로이)는 달라요.' },
        { id: -1044, level: 'similar', why: '겨울에 입는 미니인 점은 같지만 H라인 가죽이라 느낌은 많이 달라요. 상의를 고르는 방법도 달라져요.' },
        { id: 112, level: 'similar', why: '그레이 계열 울 혼방 미니로 겨울 코디 역할이 비슷해요.' },
      ], pair_ids: [2, 29, 3],
    } }),
    job({ id: 29, kind: 'compare', status: 'done', created_at: ago(900), updated_at: ago(880), src: local('demo/jacket-leather.jpg'),
      input: { candidates: [{ name: '카키 울 벨트 재킷', source_url: '' }, { name: '브라운 레더 퍼 재킷', source_url: '', note: '32만 원 · 시즌오프 30% 할인 중' }, { name: '카키 코튼 필드 재킷', source_url: '' }],
        images: [local('demo/jacket-wool.jpg'), local('demo/jacket-leather.jpg'), local('demo/jacket-cotton.jpg')] }, result: {
      pick: 1, headline: '브라운 레더 퍼 재킷을 추천해요', reason: '카키 계열 겉옷은 이미 있어 브라운 레더가 새 조합을 만듭니다.',
      options: [
        { name: '카키 울 벨트 재킷', seg: 'outer', subtype: '', verdict: 'think', why: '단정하지만 가진 코트와 쓰임이 겹칩니다.', duplicates: [] },
        { name: '브라운 레더 퍼 재킷', seg: 'outer', subtype: '', verdict: 'buy', why: '소재가 달라 겨울 코디의 폭이 넓어집니다.', duplicates: [] },
        { name: '카키 코튼 필드 재킷', seg: 'outer', subtype: '', verdict: 'skip', why: '두께가 얇아 입을 수 있는 기간이 짧습니다.', duplicates: [] },
      ],
      // 고른 후보의 상품컷 (찜한 옷에 둘 수 있다). 예시는 비슷한 옷장 사진을 빌려 쓴다
      candidate: { name: '브라운 레더 퍼 재킷', seg: 'outer', subtype: '재킷', image: local('products/jacket-black-v1.png'), bounds: { x: 0.1515, y: 0.0463, w: 0.6962, h: 0.9338, aspect: 1 }, attrs: {} },
    } }),
    // 답장이 도착한 쪽지 (27번 제안에 붙는다)
    job({ id: 45, kind: 'question', status: 'done', created_at: ago(30), updated_at: ago(12), input: { parent_id: 27, question: '가방은 뭐가 어울릴까요?' },
      result: { answer: '검은 숄더백이 가장 단정합니다. 서류가 많다면 큰 가방도 좋습니다.', item_ids: [-1019, 24] } }),
    // 이어서 묻기 (31번 제안에 붙는다)
    // 새 형식 답장: 결론 + 짧은 항목, 글 속 {{옷 id}}는 옷 칩으로 보인다
    job({ id: 61, kind: 'question', status: 'done', created_at: ago(10), updated_at: ago(4), input: { parent_id: 27, question: '날이 추우면 뭘 더 걸치면 좋을까요?' },
      result: { answer: '{{106}}을 더하시면 출근 차림이 단정하게 유지돼요.', points: ['허리선이 보이는 길이라 와이드 팬츠와 비율이 맞아요', '{{90}}처럼 금장 단추가 있는 크롭도 잘 어울려요', '실내에서는 벗어 어깨에 두르셔도 좋아요'], item_ids: [106, 90] } }),
    // 내 코디 평가의 답: 잘된 점 · 개선할 점 · 그 외
    job({ id: 68, kind: 'question', status: 'done', created_at: ago(14), updated_at: ago(13), input: { mode: 'critique', item_ids: [13, 1, 3], question: '궁금한 점: 전체 조화' },
      result: { answer: '단정하고 안정적인 조합이에요.', review: { good: ['{{13}}와 {{1}}의 흑백 대비가 또렷해요'], improve: ['{{3}} 대신 낮은 굽을 신으면 롱스커트의 무게가 덜해요'], etc: ['출근이나 전시회처럼 차분한 자리에 잘 맞아요'] }, item_ids: [13, 1] } }),
    // 착용컷 비교: 이미 찍은 착용컷 두 장 (사진은 images와 같은 순서의 srcs)
    job({ id: 69, kind: 'question', status: 'done', created_at: ago(12), updated_at: ago(11), srcs: [local('demo/recent-duffle.jpg'), local('demo/recent-khaki.jpg'), local('demo/look-mustang.jpg')],
      input: { mode: 'shots', question: '토요일 전시회에 입을 거예요. 오래 걸어요', shots: [{ title: '더플코트 산책 코디', item_ids: [13, 1, 3] }, { title: '카키 재킷 전시회 코디', item_ids: [106, 90] }, { title: '무스탕 겨울 코디', item_ids: [-1024, -1044, 37] }] },
      result: { answer: '전시회에는 「카키 재킷 전시회 코디」를 권해 드려요. 선이 더 간결해서 차분한 자리에 잘 어울려요.', shots: { pick: 1, notes: ['포근하고 편안해 보이지만 전시회에는 조금 캐주얼해요. 주말 산책에 더 좋아요.', '{{106}}의 짧은 길이가 비율을 잡아 주고 색이 차분해요.', '따뜻하고 존재감이 있지만 실내에서 오래 걷기에는 부피가 커요. 추운 날 야외 약속에 어울려요.'],
        fits: [[{ want: '토요일 전시회', fit: 'maybe', why: '밝은 더플코트와 니트 무늬가 전시회에는 조금 캐주얼해요.' }, { want: '오래 걷기', fit: 'yes', why: '굽이 낮은 신발과 레그워머라 편하고 따뜻해요.' }],
          [{ want: '토요일 전시회', fit: 'yes', why: '카키와 짙은 초록이 차분해 전시 공간에 잘 어울려요.' }, { want: '오래 걷기', fit: 'maybe', why: '부츠 굽 높이가 사진에서 다 보이지 않아요.' }],
          [{ want: '토요일 전시회', fit: 'yes', why: '무스탕에 데님이라 단정하면서 존재감이 있어요.' }, { want: '오래 걷기', fit: 'no', why: '겉옷이 무겁고 부피가 커서 실내에서는 들고 다녀야 해요.' }]] }, item_ids: [] } }),
    job({ id: 44, kind: 'question', status: 'pending', created_at: ago(1), input: { parent_id: 31, question: '신발을 플랫으로 바꾸면 어때요?' } }),
    // 100 프레싱 룸(옷 맡기기): 손질 중 1 · 맡김 2 · 확인 대기 1 · 진열 완료 2 · 보류 1. 맡긴 원본은 src, 진열된 상품컷은 result.image
    job({ id: 52, kind: 'pressing', status: 'running', created_at: ago(6), updated_at: ago(2), src: local('originals/legwarmer-ivory-support.webp'),
      input: { clothes_id: 900001, name: '도톰 부클 레그워머' } }),
    job({ id: 53, kind: 'pressing', status: 'pending', created_at: ago(4), src: local('demo/skirt-check.jpg'), input: { clothes_id: 900002, name: '핑크 체크 플레어 미니스커트' } }),
    job({ id: 54, kind: 'pressing', status: 'pending', created_at: ago(3), src: local('demo/jacket-wool.jpg'), input: { clothes_id: 900003, name: '카키 울 벨트 재킷' } }),
    // 검수 불통과: 한 번 만든 사진과 검수 의견이 남아 주인이 보고 고르거나, 이 사진으로 이어서 고치거나, 처음부터 다시 만든다
    job({ id: 57, kind: 'look_image', status: 'failed', created_at: ago(25), updated_at: ago(15), input: { title: '레그워머 겨울 코디', item_ids: [-1024, -1044, 37],
      // 한 번 다시 맡긴 착용컷: 지난 결과가 상담에 그대로 남는다
      past: [{ at: ago(21), again: ago(20), failed: true, how: 'continue', fix: '가방을 납작한 정사각형으로', result: { attempts: [{ image: local('demo/look-mustang.jpg'), problems: ['가방이 상품컷보다 세로로 길어 보여요.'] }] } }],
      log: [{ at: ago(25), ev: 'received' }, { at: ago(24), ev: 'start' }, { at: ago(21), ev: 'failed', note: '가방이 상품컷보다 세로로 길어 보여요.' },
        { at: ago(20), ev: 'continue', note: '가방을 납작한 정사각형으로' }, { at: ago(18), ev: 'start' }, { at: ago(15), ev: 'failed', note: '레그워머가 상품컷의 골지 니트 대신 부클 소재처럼 보여요.' }] },
      error: '착용컷 검수 불통과: 레그워머가 상품컷의 골지 니트 대신 부클 소재처럼 보여요.',
      result: { attempts: [
        { image: local('demo/look-mustang.jpg'), problems: ['레그워머가 상품컷의 골지 니트 대신 부클 소재처럼 보여요.'] },
      ], comment: '포근한 무스탕에 레그워머로 겨울 무드를 더했어요.' } }),
    job({ id: 58, kind: 'pressing', status: 'failed', created_at: ago(50), updated_at: ago(44), src: local('originals/legwarmer-ivory-support.webp'), input: { clothes_id: 900006, name: '부클 레그워머 차콜' },
      error: '상품컷 검수 불통과: 색이 원본보다 어두워요.',
      result: { attempts: [
        { image: local('products/scarfleg-00000000-38-v1.png'), problems: ['색이 원본보다 어두워요. 흰색이 섞인 차콜로 고쳐 주세요.'] },
      ], analysis: { seg: 'scarfleg', subtype: '레그워머', name: '도톰 부클 레그워머', option: '차콜' } } }),
    // 확인 대기: 상품컷을 만들었지만 아직 진열에 걸지 않았다 (applied: false)
    job({ id: 56, kind: 'pressing', status: 'done', created_at: ago(30), updated_at: ago(8), input: { clothes_id: 37, mode: 'repair', name: '도톰 따뜻 부클 레그워머', title: '도톰 따뜻 부클 레그워머 수선', memo: '색은 차콜, 소재는 부클', seg: 'scarfleg', subtype: '레그워머', option: '아이보리 / FREE', attrs: { subtype: '레그워머', color: '아이보리', material: '울', pattern: '무지', season: '가을·겨울', mood: '캐주얼' }, current: local('products/scarfleg-00000000-37-v1.png') },
      result: { clothes_id: 37, mode: 'repair', seg: 'scarfleg', name: '도톰 따뜻 부클 레그워머', image: local('products/scarfleg-00000000-38-v1.png'), before: local('products/scarfleg-00000000-37-v1.png'), applied: false } }),
    job({ id: 55, kind: 'pressing', status: 'done', created_at: ago(40), updated_at: ago(12), src: local('originals/legwarmer-ivory-support.webp'),
      // 등록 메모와 다시 손질하며 적은 고칠 점 (요청 조건에 함께 보인다)
      input: { clothes_id: 900005, name: '부클 레그워머', memo: '아이보리 한 쌍만, 신발은 빼 주세요', feedback: { fix: '라벨을 조금 더 작게', earlier: ['골지 부분을 더 촘촘하게'] } },
      // owner_keys: 주인이 등록할 때 넣은 칸. 나머지는 프레싱 룸이 채운 값(AI)으로 표시된다
      result: { clothes_id: 900005, seg: 'scarfleg', subtype: '레그워머', name: '도톰 따뜻 부클 레그워머', option: '아이보리 / FREE', image: local('products/scarfleg-00000000-37-v1.png'), applied: false,
        attrs: { color: '아이보리', material: '울', pattern: '무지', season: '가을·겨울', mood: '캐주얼', wear_height: '종아리', purchase_size: 'FREE' }, owner_keys: ['color', 'purchase_size', 'option'] } }),
    job({ id: 39, kind: 'pressing', status: 'done', created_at: ago(90), updated_at: ago(86), input: { clothes_id: 1, name: '블랙 플레어 롱스커트' },
      result: { clothes_id: 1, seg: 'bottom', name: '샘플 상점 밴딩 플레어 윗트니 롱스커트', image: local('products/skirt-black-v1.png') } }),
    job({ id: 37, kind: 'pressing', status: 'done', created_at: ago(200), updated_at: ago(196), input: { clothes_id: -1009, name: '하트 귀걸이' },
      result: { clothes_id: -1009, seg: 'jewel', name: '비대칭 하트 드롭 귀걸이', image: local('products/asymmetric-heart-earrings-v1.png') } }),
    job({ id: 35, kind: 'pressing', status: 'failed', created_at: ago(120), updated_at: ago(110), src: local('demo/jacket-leather.jpg'), input: { clothes_id: 900004, name: '브라운 레더 퍼 재킷' },
      error: '분석 보류: 사진에 옷이 여러 벌이라 맡기신 옷을 정하지 못했습니다. 메모에 대상 상품을 적어 다시 맡겨 주세요.' }),
    // busy 장면: 방마다 차례를 기다리는 요청을 더 쌓는다 (대기 자리 모양 확인용)
    ...(scene === 'busy' ? [
      job({ id: 46, kind: 'outfit', status: 'pending', created_at: ago(2), input: { request: '여행 가서 입을 코디', base_ids: [7] } }),
      job({ id: 47, kind: 'purchase', status: 'pending', created_at: ago(2), src: local('demo/skirt-check.jpg'), input: { name: '핑크 체크 플레어 미니스커트' } }),
      job({ id: 48, kind: 'compare', status: 'pending', created_at: ago(1), src: local('demo/jacket-leather.jpg'),
        input: { candidates: [{ name: '카키 울 벨트 재킷', source_url: '' }, { name: '브라운 레더 퍼 재킷', source_url: '' }], images: [local('demo/jacket-wool.jpg'), local('demo/jacket-leather.jpg')] } }),
      job({ id: 49, kind: 'purchase', status: 'pending', created_at: ago(1), src: local('demo/jacket-cotton.jpg'), input: { name: '카키 코튼 필드 재킷' } }),
    ] : []),
  ];
}
