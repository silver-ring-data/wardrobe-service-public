// 입구 장면의 하늘빛: 해 뜨고 지는 시각을 기준으로 새벽 · 아침 · 낮 · 노을 · 저녁 · 밤의 빛을 정해 두고, 그 사이는 시각에 따라 이어 섞는다.
// 벽에는 위 · 아래 두 색의 얇은 면을 겹치고(위는 하늘, 아래는 지평선 쪽), 그림에는 어둡기(dim)와 노을빛(warm)을 건다.

type Rgba = [number, number, number, number];
type Light = { top: Rgba; bottom: Rgba; dim: number; warm: number };
const MIN = 60_000;

const NIGHT: Light = { top: [20, 24, 46, 0.64], bottom: [28, 30, 56, 0.6], dim: 0.74, warm: 0 };
const DAY: Light = { top: [255, 255, 255, 0], bottom: [255, 255, 255, 0], dim: 1, warm: 0 };

/** 해 뜨는 시각(rise) · 지는 시각(set) 기준 몇 분에 어떤 빛인지. 위에서 아래로 시간 순서 */
const POINTS: { from: 'rise' | 'set'; min: number; light: Light }[] = [
  { from: 'rise', min: -70, light: NIGHT },
  { from: 'rise', min: -15, light: { top: [96, 92, 140, 0.42], bottom: [236, 170, 160, 0.3], dim: 0.84, warm: 0.06 } },
  { from: 'rise', min: 40, light: { top: [255, 236, 214, 0.1], bottom: [255, 214, 170, 0.14], dim: 0.98, warm: 0.04 } },
  { from: 'rise', min: 120, light: DAY },
  { from: 'set', min: -120, light: DAY },
  { from: 'set', min: -45, light: { top: [255, 214, 160, 0.12], bottom: [255, 176, 104, 0.26], dim: 0.97, warm: 0.12 } },
  { from: 'set', min: 5, light: { top: [150, 110, 150, 0.34], bottom: [242, 140, 96, 0.42], dim: 0.86, warm: 0.18 } },
  { from: 'set', min: 35, light: { top: [62, 56, 104, 0.52], bottom: [150, 96, 120, 0.42], dim: 0.78, warm: 0.08 } },
  { from: 'set', min: 80, light: NIGHT },
];

/** 해 시각을 받지 못했을 때 쓰는 오늘의 해 뜨는 · 지는 시각(6:40 · 17:40) */
function fallbackSun(now: number) {
  const d = new Date(now);
  return { rise: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 40).getTime(), set: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 17, 40).getTime() };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgba = (a: Rgba, b: Rgba, t: number) => a.map((v, i) => mix(v, b[i], t)) as Rgba;
const css = ([r, g, b, a]: Rgba) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${a.toFixed(3)})`;

/** 지금 시각의 하늘빛. lamps는 가로등 · 시계 불을 켤지(해 지기 직전부터 해 뜬 직후까지) */
export function lightAt(now: number, rise: number | null, set: number | null) {
  const sun = rise != null && set != null ? { rise, set } : fallbackSun(now);
  const at = POINTS.map(p => ({ t: sun[p.from] + p.min * MIN, light: p.light }));
  let light = NIGHT;
  for (let i = 0; i < at.length - 1; i++) {
    if (now >= at[i].t && now < at[i + 1].t) {
      const t = (now - at[i].t) / (at[i + 1].t - at[i].t), a = at[i].light, b = at[i + 1].light;
      light = { top: mixRgba(a.top, b.top, t), bottom: mixRgba(a.bottom, b.bottom, t), dim: mix(a.dim, b.dim, t), warm: mix(a.warm, b.warm, t) };
      break;
    }
  }
  // 건물 · 층 명패는 서비스 안내라 덜 어둡게 둔다(어둡기를 3할만 따른다)
  const soft = 1 - (1 - light.dim) * 0.3;
  return {
    vars: {
      '--tint-top': css(light.top),
      '--tint-bottom': css(light.bottom),
      '--dark': `brightness(${light.dim.toFixed(3)}) saturate(${mix(0.8, 1, (light.dim - 0.74) / 0.26).toFixed(3)}) sepia(${light.warm.toFixed(3)})`,
      // 별: 노을이 걷힐 무렵(어둡기 0.8)부터 하나둘 보이고 밤에 다 뜬다
      '--stars': Math.min(1, Math.max(0, (0.8 - light.dim) / 0.06)).toFixed(2),
      '--dark-soft': `brightness(${soft.toFixed(3)}) sepia(${(light.warm * 0.6).toFixed(3)})`,
    },
    lamps: now < sun.rise + 10 * MIN || now > sun.set - 10 * MIN,
    dark: light.dim < 0.9,
  };
}

/** 미리보기에서 고르는 때: 해 시각 기준으로 그 빛이 가장 잘 보이는 순간 */
export const PREVIEW_TIMES = { 새벽: { from: 'rise', min: -15 }, 낮: { from: 'rise', min: 300 }, 노을: { from: 'set', min: 5 }, 저녁: { from: 'set', min: 35 }, 밤: { from: 'set', min: 180 } } as const;
export type PreviewTime = keyof typeof PREVIEW_TIMES;

/** 미리보기 때를 실제 밀리초 시각으로 */
export function previewNow(time: PreviewTime, now: number, rise: number | null, set: number | null) {
  const sun = rise != null && set != null ? { rise, set } : fallbackSun(now);
  const p = PREVIEW_TIMES[time];
  return sun[p.from] + p.min * MIN;
}

/** 계절. 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울 (나무 잎 · 가을 낙엽을 바꾼다) */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const seasonOf = (d: Date): Season => (['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'] as const)[d.getMonth()];
