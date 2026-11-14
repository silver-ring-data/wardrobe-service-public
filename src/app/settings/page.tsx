import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SettingsView } from '@/components/site/SettingsView';
import { lockEnabled } from '@/lib/auth';
import { logout } from '@/app/login/actions';

export const metadata: Metadata = { title: '설정' };

/** 계정(로그아웃). 잠금 여부는 배포 환경 값이라 요청 때 확인한다 */
async function Account() {
  await connection();
  if (!lockEnabled()) return null;
  return (
    <section className="form-section profile-account">
      <h2>계정</h2><p>이 기기에서 옷장을 닫으려면 로그아웃하세요. 다시 열 때 비밀번호가 필요해요.</p>
      <form action={logout}><button type="submit" className="button">로그아웃</button></form>
    </section>
  );
}

export default function SettingsPage() {
  return <SettingsView account={<Suspense><Account /></Suspense>} />;
}
