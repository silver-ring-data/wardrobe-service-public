import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SettingsView } from '@/components/site/SettingsView';
import { lockEnabled } from '@/lib/auth';
import { logout } from '@/app/login/actions';
import { getAiStatus } from '@/app/ai-job-actions';
import { AiConnection } from '@/components/site/AiConnection';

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

/** AI 연결: 상품컷 만들기와 컨시어지 요청이 함께 쓰는 PC 작업자 스위치. Supabase가 없거나 구경 모드면 숨긴다 */
async function Ai() {
  await connection();
  const status = await getAiStatus();
  if (!status?.owner) return null;
  return (
    <section className="form-section">
      <h2>AI 연결</h2><p>새 옷 상품컷 만들기와 컨시어지 요청을 PC의 컨시어지가 처리해요. 끄면 요청은 쌓여 있다가 다시 켤 때 처리돼요.</p>
      <AiConnection status={status} />
    </section>
  );
}

export default function SettingsPage() {
  return <SettingsView ai={<Suspense><Ai /></Suspense>} account={<Suspense><Account /></Suspense>} />;
}
