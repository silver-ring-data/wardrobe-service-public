import 'server-only';
// 코디 추천의 그날 날씨 · 입구의 지금 날씨: 무료 날씨 서비스 Open-Meteo(키 없음, AI 아님)로 장소 이름을 좌표로 바꾸고 그날 예보를 찾는다.
// 예보는 16일 앞까지만 있다. 찾지 못하면 null을 돌려주고, 작업자는 날짜의 계절로 판단한다.
// 보내는 값은 장소 이름과 좌표 · 날짜뿐이다.

export type DayWeather = { date: string; place: string; min: number; max: number; rain: number; sky: string; text: string };

const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const MAX_DAYS = 16;

/** WMO 날씨 코드를 짧은 한국어로. 1(대체로 맑음)은 맑음으로 본다 */
function skyOf(code: number): string {
  if (code <= 1) return '맑음';
  if (code <= 3) return '구름';
  if (code <= 48) return '안개';
  if (code <= 67 || (code >= 80 && code <= 82)) return '비';
  if (code <= 77 || code === 85 || code === 86) return '눈';
  return '뇌우';
}

/**
 * revalidate초마다 새로 받는다. Next의 fetch 캐시는 시간이 지난 뒤 첫 요청에 옛 값을 먼저 주므로(방문이 뜸하면 어제 예보가 나온다),
 * 시간 칸을 머리글에 넣어 칸이 바뀌면 다른 캐시로 보게 한다
 */
async function getJson(url: string, revalidate = 3600): Promise<unknown> {
  const slot = String(Math.floor(Date.now() / (revalidate * 1000)));
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'x-slot': slot }, next: { revalidate } });
  if (!res.ok) throw new Error(`날씨 서비스 응답 ${res.status}`);
  return res.json();
}

/**
 * 장소 이름 → 좌표. 한글 이름으로는 같은 이름의 작은 마을이 먼저 나오고 큰 도시는 「부산광역시」처럼 행정 이름으로만 나온다.
 * 그래서 이름과 앞 낱말(「서울 마포구」 → 서울)에 시 · 광역시 · 특별시를 붙여 함께 찾고, 인구가 가장 많은 곳을 고른다
 */
async function geocode(place: string): Promise<{ lat: number; lon: number; name: string } | null> {
  const bases = [place, place.split(/\s+/)[0]];
  const names = [...new Set(bases.flatMap(b => [b, `${b}시`, `${b}광역시`, `${b}특별시`]))];
  type Hit = { latitude: number; longitude: number; name: string; population?: number };
  const found = (await Promise.all(names.map(n => getJson(`${GEO}?name=${encodeURIComponent(n)}&count=10&language=ko&format=json`, 30 * 86_400)
    .then(r => (r as { results?: Hit[] }).results ?? []).catch(() => [] as Hit[])))).flat();
  const hit = found.sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
  return hit ? { lat: hit.latitude, lon: hit.longitude, name: place } : null;
}

/** 그날 예보. date는 YYYY-MM-DD(한국 날짜). 16일보다 멀거나 지난 날이거나 찾지 못하면 null */
export async function dayWeather(date: string, place: string): Promise<DayWeather | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !place.trim()) return null;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const days = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  if (days < 0 || days > MAX_DAYS - 1) return null;
  try {
    const at = await geocode(place.trim().slice(0, 40));
    if (!at) return null;
    const r = await getJson(`${FORECAST}?latitude=${at.lat}&longitude=${at.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&start_date=${date}&end_date=${date}`) as
      { daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: (number | null)[]; weather_code?: number[] } };
    const d = r.daily;
    if (!d?.temperature_2m_max?.length || !d.temperature_2m_min?.length) return null;
    const min = Math.round(d.temperature_2m_min[0]), max = Math.round(d.temperature_2m_max[0]);
    const rain = Math.round(d.precipitation_probability_max?.[0] ?? 0), sky = skyOf(d.weather_code?.[0] ?? 0);
    const md = `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;
    return { date, place: at.name, min, max, rain, sky, text: `${md} ${at.name} · ${sky} · ${min}~${max}°${rain ? ` · 강수 ${rain}%` : ''}` };
  } catch (e) {
    console.error('[weather]', e);
    return null;
  }
}

/** 벽 달력의 날씨. day: 그날의 예보나 지나간 날씨, usual: 예보가 아직 없는 먼 날이라 지난 세 해 같은 무렵의 평균 */
export type DiaryWeather = { kind: 'day' | 'usual'; place: string; sky: string; min: number; max: number; rain: number };
type Daily = { temperature_2m_max?: (number | null)[]; temperature_2m_min?: (number | null)[]; weather_code?: (number | null)[]; precipitation_sum?: (number | null)[] };
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);

/** 벽 달력에서 고른 날의 날씨. 앞으로 보름은 예보, 지난 날은 기록, 그보다 먼 날은 예년 평균을 찾는다 */
export async function diaryWeather(date: string, place: string): Promise<DiaryWeather | null> {
  const near = await dayWeather(date, place);
  if (near) return { kind: 'day', place: near.place, sky: near.sky, min: near.min, max: near.max, rain: near.rain };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !place.trim()) return null;
  const DAY = 86_400_000, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const ago = (Date.parse(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })) - Date.parse(date)) / DAY;
  try {
    const at = await geocode(place.trim().slice(0, 40));
    if (!at) return null;
    const daily = async (api: string, start: string, end: string) => ((await getJson(`${api}?latitude=${at.lat}&longitude=${at.lon}&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum&timezone=auto&start_date=${start}&end_date=${end}`, 86_400)) as { daily?: Daily }).daily ?? {};
    const daysOf = (d: Daily) => (d.temperature_2m_max ?? []).flatMap((max, i) => {
      const min = d.temperature_2m_min?.[i];
      return max == null || min == null ? [] : [{ max, min, code: d.weather_code?.[i] ?? 0, wet: (d.precipitation_sum?.[i] ?? 0) >= 1 }];
    });
    if (ago > 0) {
      // 예보 서비스는 지난 석 달까지 들고 있고, 그 전은 기록 서비스에 있다
      const [d] = daysOf(await daily(ago > 60 ? ARCHIVE : FORECAST, date, date));
      return d ? { kind: 'day', place: at.name, sky: skyOf(d.code), min: Math.round(d.min), max: Math.round(d.max), rain: 0 } : null;
    }
    // 지난 세 해의 같은 날 앞뒤 사흘(21일). 기록이 아직 없는 날은 빼도록 이미 지난 해부터 센다
    const [y, m, dd] = date.split('-').map(Number), thisYear = new Date().getUTCFullYear();
    const found = (await Promise.all([1, 2, 3].map(n => { const t = Date.UTC(Math.min(y, thisYear) - n, m - 1, dd); return daily(ARCHIVE, iso(t - 3 * DAY), iso(t + 3 * DAY)); }))).flatMap(daysOf);
    if (!found.length) return null;
    const skies = found.map(d => skyOf(d.code)), count = (s: string) => skies.filter(x => x === s).length;
    return { kind: 'usual', place: at.name, sky: [...new Set(skies)].sort((a, b) => count(b) - count(a))[0], min: mean(found.map(d => d.min)), max: mean(found.map(d => d.max)), rain: Math.round(found.filter(d => d.wet).length / found.length * 100) };
  } catch (e) {
    console.error('[weather]', e);
    return null;
  }
}

/** 주간 날씨 (입구 날씨 안내판을 누르면 여는 창). date는 그 지역 날짜(YYYY-MM-DD) */
export type WeekWeather = { place: string; days: { date: string; sky: string; min: number; max: number; rain: number }[] };

/** 오늘부터 7일 예보. 한 시간마다 새로 받는다. 찾지 못하면 null */
export async function weekWeather(place: string): Promise<WeekWeather | null> {
  if (!place.trim()) return null;
  try {
    const at = await geocode(place.trim().slice(0, 40));
    if (!at) return null;
    const r = await getJson(`${FORECAST}?latitude=${at.lat}&longitude=${at.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=7&timezone=auto`) as
      { daily?: { time?: string[]; temperature_2m_max?: (number | null)[]; temperature_2m_min?: (number | null)[]; precipitation_probability_max?: (number | null)[]; weather_code?: (number | null)[] } };
    const d = r.daily;
    const days = (d?.time ?? []).flatMap((date, i) => {
      const max = d?.temperature_2m_max?.[i], min = d?.temperature_2m_min?.[i];
      return max == null || min == null ? [] : [{ date, sky: skyOf(d?.weather_code?.[i] ?? 0), min: Math.round(min), max: Math.round(max), rain: Math.round(d?.precipitation_probability_max?.[i] ?? 0) }];
    });
    return days.length ? { place: at.name, days } : null;
  } catch (e) {
    console.error('[weather]', e);
    return null;
  }
}

/** rise · set은 오늘 해 뜨는 · 지는 시각(밀리초 시각). 받지 못하면 null */
export type NowWeather = { place: string; sky: string; temp: number; day: boolean; rise: number | null; set: number | null };

/** 지금 날씨 (입구의 날씨 안내판 · 공원 시계 · 하늘빛). 15분마다 새로 받는다. 찾지 못하면 null */
export async function nowWeather(place: string): Promise<NowWeather | null> {
  if (!place.trim()) return null;
  try {
    const at = await geocode(place.trim().slice(0, 40));
    if (!at) return null;
    const r = await getJson(`${FORECAST}?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,weather_code,is_day&daily=sunrise,sunset&forecast_days=1&timezone=auto`, 900) as
      { current?: { temperature_2m?: number; weather_code?: number; is_day?: number }; utc_offset_seconds?: number; daily?: { sunrise?: string[]; sunset?: string[] } };
    const c = r.current;
    if (typeof c?.temperature_2m !== 'number') return null;
    // 해 뜨고 지는 시각은 그 지역 시각 글자(「2026-12-12T07:43」)로 오므로, 지역 시차를 빼 밀리초 시각으로 바꾼다
    const at0 = (t?: string) => { const ms = t ? Date.parse(`${t}Z`) - (r.utc_offset_seconds ?? 0) * 1000 : NaN; return Number.isFinite(ms) ? ms : null; };
    return { place: at.name, sky: skyOf(c.weather_code ?? 0), temp: Math.round(c.temperature_2m), day: c.is_day !== 0, rise: at0(r.daily?.sunrise?.[0]), set: at0(r.daily?.sunset?.[0]) };
  } catch (e) {
    console.error('[weather]', e);
    return null;
  }
}
