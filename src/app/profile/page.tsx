import type { Metadata } from 'next';
import { Profile } from '@/components/site/Profile';

export const metadata: Metadata = { title: '내 정보' };

export default function ProfilePage() {
  return <Profile />;
}
