// 이미지 작업(착용컷 · 상품컷)의 기록으로 자동 검수와 주인 판단, ADR 0015 전후 비용, 자주 고친 칸을 센다 (이슈 #240, docs/job-stats.md).
// 읽기만 하고, 작업의 이름 · 글 · 사진은 출력하지 않는다. 사용: node --env-file=.env.local scripts/job-stats.mjs [작업자 기록 파일]
import { readFileSync } from 'node:fs';

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) throw new Error('SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY가 필요합니다. --env-file=.env.local로 실행해 주세요.');

const pct = (n, of) => (of ? `${n}/${of} (${Math.round((n / of) * 100)}%)` : '0/0');
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const mmss = s => `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초`;
const avg = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const tally = xs => Object.entries(xs.reduce((o, x) => ({ ...o, [x]: (o[x] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

// ── 1. 작업 기록 (ai_jobs) ──
const SELECT = 'id,kind,status,created_at,mode:input->>mode,log:input->log,attempts:result->attempts,look_id:result->>look_id,owner_keys:result->owner_keys';
const jobs = [];
for (let from = 0; ; from += 500) {
  const r = await fetch(`${url}/rest/v1/ai_jobs?select=${encodeURIComponent(SELECT)}&kind=in.(look_image,pressing)&order=id&limit=500&offset=${from}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`작업 기록을 읽지 못했습니다 (${r.status}).`);
  const page = await r.json();
  jobs.push(...page);
  if (page.length < 500) break;
}
/** 검수에서 떨어진 것이 아니라 일을 시작하지 못했거나 멈춘 실패 */
const BROKE = /^(사진에서 어떤 옷을|준비하던 중 작업이 멈춰|맡긴 옷을|Codex |.*시간이 초과)/;
/** 작업의 기록을 「만들기 한 번」 단위로 자른다: 검수 결과와 바로 다음에 주인이 한 일 */
const rounds = jobs.flatMap(j => {
  const log = j.log ?? [];
  return log.flatMap((l, i) => {
    if (l.ev !== 'done' && l.ev !== 'failed') return [];
    const next = log[i + 1]?.ev ?? (j.look_id ? 'saved' : 'none');
    return [{ kind: j.kind === 'look_image' ? '착용컷' : j.mode === 'repair' ? '수선' : '새 옷', at: l.at, review: l.ev === 'done' ? 'pass' : BROKE.test(l.note ?? '') ? 'broke' : 'reject', next }];
  });
});
const withLog = jobs.filter(j => j.log?.length);
console.log(`이미지 작업 ${jobs.length}건 중 기록이 있는 ${withLog.length}건 (${withLog[0]?.created_at.slice(0, 10)} ~ ${withLog.at(-1)?.created_at.slice(0, 10)}), 만들기 ${rounds.length}번`);
for (const kind of ['착용컷', '새 옷', '수선', '전체']) {
  const rs = rounds.filter(r => kind === '전체' || r.kind === kind), pass = rs.filter(r => r.review === 'pass'), no = rs.filter(r => r.review === 'reject');
  const n = (xs, ...ev) => xs.filter(r => ev.includes(r.next)).length, decided = no.length - n(no, 'none');
  console.log(`\n[${kind}] 만들기 ${rs.length} · 통과 ${pass.length} · 불통과 ${no.length} · 멈춤 ${rs.length - pass.length - no.length}`);
  console.log(`  불통과 뒤: 그대로 씀 ${pct(n(no, 'accept'), decided)} · 이어서 ${n(no, 'continue')} · 처음부터 ${n(no, 'retry')} · 아직 고르지 않음 ${n(no, 'none')}`);
  console.log(`  통과 뒤: 다시 맡김 ${pct(n(pass, 'continue', 'retry'), pass.length)} · 진열/찜/갤러리 ${n(pass, 'applied', 'held', 'saved')} · 그 밖 ${n(pass, 'none')}`);
}
const keyed = jobs.filter(j => j.owner_keys?.length);
console.log(`\n주인이 넣거나 고친 칸 (${keyed.length}건): ${tally(keyed.flatMap(j => j.owner_keys)).map(([k, n]) => `${k} ${n}`).join(' · ')}`);

// ── 2. 작업자 기록 파일: 데이터베이스에 기록이 없던 때(11-26 이전)의 만들기 횟수와 걸린 시간 ──
const file = process.argv[2];
if (file) {
  /** 한 번만 만들기(ADR 0015)가 main에 합쳐진 때 */
  const CUT = '11-24 23:22';
  const runs = [], open = new Map();
  let last;
  const secs = (ap, h, m, s) => (ap ? (Number(h) % 12) + (ap === 'PM' ? 12 : 0) : Number(h)) * 3600 + Number(m) * 60 + Number(s);
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/작업자를 시작합니다/.test(line)) { open.clear(); last = undefined; continue; }
    const m = /^(?:(AM|PM) |(\d\d-\d\d) )(\d+):(\d\d):(\d\d) (.*)$/.exec(line);
    if (!m) continue;
    const [, ap, day, h, mi, s, text] = m, t = secs(ap, h, mi, s);
    const start = /^작업 #(\d+) (옷 맡기기|옷 수선|착샷|착용컷)(?: \(.*\))? 시작/.exec(text);
    if (start) {
      const run = { id: start[1], kind: start[2].startsWith('착') ? '착용컷' : '상품컷', after: !!day && `${day} ${h}:${mi}` >= CUT, t, made: 0, end: '' };
      open.set(run.id, run); last = run.id; continue;
    }
    const id = /#(\d+)/.exec(text)?.[1] ?? last, run = open.get(id);
    if (!run) continue;
    if (/(상품컷|착샷|착용컷) 생성 \d+차/.test(text)) run.made++;
    const end = /^작업 #\d+ (완료|실패)(?:: (.*))?/.exec(text);
    if (end) { runs.push({ ...run, took: (t - run.t + 86400) % 86400, end: end[1] === '완료' ? 'pass' : /검수 불통과/.test(end[2] ?? '') ? 'reject' : 'broke' }); open.delete(id); }
  }
  console.log('\n작업자 기록: 맡긴 한 번마다의 만들기 횟수와 걸린 시간');
  for (const kind of ['착용컷', '상품컷']) for (const after of [false, true]) {
    const rs = runs.filter(r => r.kind === kind && r.after === after && r.made && r.end !== 'broke');
    const byJob = Object.values(rs.reduce((o, r) => ({ ...o, [r.id]: (o[r.id] ?? 0) + r.made }), {}));
    console.log(`  ${kind} ${after ? '0015 뒤' : '0015 전'}: 맡김 ${rs.length}번(작업 ${byJob.length}건) · 한 번에 만든 수 평균 ${avg(rs.map(r => r.made)).toFixed(2)} · 작업 하나에 만든 수 평균 ${avg(byJob).toFixed(2)} · 걸린 시간 중앙값 ${mmss(median(rs.map(r => r.took)))} · 검수 통과로 끝남 ${pct(rs.filter(r => r.end === 'pass').length, rs.length)}`);
  }
}
