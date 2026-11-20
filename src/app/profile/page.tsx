import type { Metadata } from 'next';
import { Profile } from '@/components/site/Profile';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '내 정보' };

/** 내 정보: 사이즈·좋아하는 분위기·피하고 싶은 스타일. 화면 설정과 로그아웃은 설정(/settings)에 있다 */
export default function ProfilePage() {
  return <PageFade><Profile /></PageFade>;
}
