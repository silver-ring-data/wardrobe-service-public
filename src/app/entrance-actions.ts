'use server';
// 입구(첫 화면)의 지금 날씨 · 주간 날씨. 주인에게는 내 정보의 사는 곳, 구경하는 사람에게는 서울의 날씨를 돌려준다(사는 곳을 보이지 않는다)
import { getRole } from '@/lib/auth-server';
import { homeRegion } from '@/lib/customer-card';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { nowWeather, weekWeather, type NowWeather, type WeekWeather } from '@/lib/weather';

/** 날씨를 볼 장소. 로그인하지 않았으면 null */
async function placeOf(): Promise<string | null> {
  const role = await getRole();
  if (!role) return null;
  return role === 'owner' && supabaseEnabled() ? homeRegion().catch(() => '서울') : '서울';
}

export async function entranceWeather(): Promise<NowWeather | null> {
  const place = await placeOf();
  return place ? nowWeather(place) : null;
}

/** 날씨 안내판을 누르면 여는 주간 날씨 */
export async function entranceWeek(): Promise<WeekWeather | null> {
  const place = await placeOf();
  return place ? weekWeather(place) : null;
}
