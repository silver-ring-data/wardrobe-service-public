'use server';
// 입구(첫 화면)의 지금 날씨. 주인에게는 내 정보의 사는 곳, 구경하는 사람에게는 서울의 날씨를 돌려준다(사는 곳을 보이지 않는다)
import { getRole } from '@/lib/auth-server';
import { homeRegion } from '@/lib/customer-card';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { nowWeather, type NowWeather } from '@/lib/weather';

export async function entranceWeather(): Promise<NowWeather | null> {
  const role = await getRole();
  if (!role) return null;
  const place = role === 'owner' && supabaseEnabled() ? await homeRegion().catch(() => '서울') : '서울';
  return nowWeather(place);
}
