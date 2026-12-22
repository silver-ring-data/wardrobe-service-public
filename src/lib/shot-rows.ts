// 착용컷 촬영 조건의 값과, 전표 · 결과에 적는 글. 상담 화면과 시연용 이야기(src/data/demo-talk.ts)가 함께 쓴다.
import { BACKGROUNDS, BANGS, BODIES, EXPRESSIONS, HAIRS, LOOK_MODELS, POSES, FACE_STYLES, SHOT_TIMES, SIDES } from '@/lib/look-options';

/** 촬영 조건의 실제 값 (requestLookImage에 그대로 넘긴다). 얼굴은 설정의 매장 모델 얼굴을 쓴다 */
export type ShotOpt = { model: string; body?: string; hair: string; bangs?: string; side?: string; background: string; background_note?: string; time: string; memo?: string; face?: string; faceStyle?: string; expression?: string; pose?: string };

/**
 * 촬영 조건을 서식의 탭(촬영 배경 · 모델 · 헤어 · 포즈)대로 나눈 채워진 행 [탭, [칸, 값][]] (지난 조건 · 확인 전표 · 착용컷 결과).
 * 옷 정보의 infoTabRows와 같은 모양이라 TabSummary로 그린다. 마네킹은 헤어 · 포즈를 묻지 않는다
 */
export function shotTabs(o: ShotOpt): [string, [string, string][]][] {
  const label = <T extends { key: string; label: string }>(xs: readonly T[], k?: string) => xs.find(x => x.key === k)?.label ?? '';
  const manq = o.model === 'mannequin';
  const tabs: [string, [string, string][]][] = [
    ['촬영 배경', [['배경', o.background === 'custom' ? o.background_note ?? '' : label(BACKGROUNDS, o.background)], ['시간대', o.time === 'auto' ? '' : label(SHOT_TIMES, o.time)]]],
    ['모델', [['얼굴', label(LOOK_MODELS, o.model)], ['얼굴 사진', o.model === 'face' && o.faceStyle ? label(FACE_STYLES, o.faceStyle) : ''], ['표정', o.model === 'face' && o.expression ? label(EXPRESSIONS, o.expression) : ''], ['체형', label(BODIES, manq ? 'standard' : o.body ?? 'me')]]],
    ['헤어', manq ? [] : [['헤어', o.hair === 'auto' ? '자동' : label(HAIRS, o.hair).replace(/\s*\(.*\)$/, '')], ['앞머리', o.bangs && o.bangs !== 'auto' ? label(BANGS, o.bangs) : ''], ['옆머리', o.side && o.side !== 'auto' ? label(SIDES, o.side) : '']]],
    ['포즈', manq ? [] : [['포즈', label(POSES, o.pose ?? 'stand')]]],
  ];
  return tabs.map(([t, rows]): [string, [string, string][]] => [t, rows.filter(([, v]) => v)]).filter(([, rows]) => rows.length);
}
/**
 * 촬영 조건을 탭마다 한 줄로 줄인 행 [탭, 값] (의뢰서 · 요약 글). 탭 안의 첫 칸은 값만, 나머지는 「앞머리 풀뱅」처럼 칸 이름을 붙인다(값에 칸 이름이 있으면 값만)
 */
export function shotRows(o: ShotOpt): [string, string][] {
  return shotTabs(o).map(([t, rows]): [string, string] => [t, rows.map(([k, v], i) => (i === 0 || v.includes(k) ? v : `${k} ${v}`)).join(', ')]);
}
export const shotSum = (o: ShotOpt) => shotRows(o).map(([k, v]) => `${k} ${v}`).join(' · ');
