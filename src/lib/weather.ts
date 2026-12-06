import 'server-only';
// 코디 추천의 그날 날씨: 무료 날씨 서비스 Open-Meteo(키 없음, AI 아님)로 장소 이름을 좌표로 바꾸고 그날 예보를 찾는다.
// 예보는 16일 앞까지만 있다. 찾지 못하면 null을 돌려주고, 작업자는 날짜의 계절로 판단한다.
// 보내는 값은 장소 이름과 좌표 · 날짜뿐이다.

export type DayWeather = { date: string; place: string; min: number; max: number; rain: number; sky: string; text: string };
/** 컨시어지 무대 창에 보이는 오늘 날씨 */
export type SkyNow = Pick<DayWeather, 'place' | 'min' | 'max' | 'sky' | 'rain'>;

const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const MAX_DAYS = 16;

/** WMO 날씨 코드를 짧은 한국어로 */
function skyOf(code: number): string {
  if (code === 0) return '맑음';
  if (code <= 3) return '구름';
  if (code <= 48) return '안개';
  if (code <= 67 || (code >= 80 && code <= 82)) return '비';
  if (code <= 77 || code === 85 || code === 86) return '눈';
  return '뇌우';
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: 3600 } });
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
  const found = (await Promise.all(names.map(n => getJson(`${GEO}?name=${encodeURIComponent(n)}&count=10&language=ko&format=json`)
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

/** 오늘(한국 날짜) 그곳의 예보. 컨시어지 무대 왼쪽 벽의 날씨 창이 쓴다 */
export async function todayWeather(place: string): Promise<SkyNow | null> {
  const w = await dayWeather(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }), place);
  return w && { place: w.place, min: w.min, max: w.max, sky: w.sky, rain: w.rain };
}
