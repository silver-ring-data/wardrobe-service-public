import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SettingsView } from '@/components/site/SettingsView';
import Link from 'next/link';
import { lockEnabled } from '@/lib/auth';
import { isAdmin } from '@/lib/auth-server';
import { LogoutButton } from '@/app/login/LogoutButton';
import { getAiStatus, getModelFaceView } from '@/app/ai-job-actions';
import { ModelDesk } from '@/components/site/ModelDesk';
import { AiConnection } from '@/components/site/AiConnection';
import { NAV, PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '설정' };

/** 계정(로그아웃). 잠금 여부는 배포 환경 값이라 요청 때 확인한다 */
async function Account() {
  await connection();
  if (!lockEnabled()) return null;
  return (
    <section className="form-section profile-account">
      <h2>계정</h2><p>이 기기에서 옷장을 닫으려면 로그아웃하세요. 다시 열 때 이메일과 비밀번호가 필요해요.</p>
      <LogoutButton />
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
      <h2>작업실 OPEN · CLOSED</h2><p>새 옷 상품컷과 컨시어지 의뢰는 PC 작업자(작업실 직원)가 처리해요. 작업실을 닫으면 의뢰는 쌓여 있다가 다시 열 때 처리돼요.</p>
      <AiConnection status={status} control />
    </section>
  );
}

/** 매장 모델: 얼굴 있는 AI 모델 착용컷에 쓰는 얼굴 보관함과 기본 얼굴 */
async function Model() {
  await connection();
  const face = await getModelFaceView();
  if (!face) return null;
  return (
    <section className="form-section">
      <h2>매장 모델</h2><p>얼굴 있는 AI 모델 착용컷에 쓰는 얼굴이에요. 기본 얼굴을 정해 두고, 착용컷을 요청할 때 다른 얼굴로 바꿀 수 있어요.</p>
      <ModelDesk face={face} />
    </section>
  );
}

/** 시연용 공개: 관리자에게만 보인다. 로컬 모드 개발 서버에서는 화면 배치를 확인할 수 있게 연다 */
async function GuestView() {
  await connection();
  if (lockEnabled() ? !(await isAdmin()) : process.env.NODE_ENV !== 'development') return null;
  return (
    <section className="form-section">
      <h2>시연용 공개</h2><p>구경하러 오신 분(시연용 계정)에게 보여 줄 옷, 룩북, 상담을 골라요. 공개하지 않은 것은 보이지 않아요.</p>
      <Link transitionTypes={NAV} className="button" href="/settings/showing">공개할 것 고르기</Link>
    </section>
  );
}

export default function SettingsPage() {
  return <PageFade><SettingsView ai={<Suspense><Ai /><Model /><GuestView /></Suspense>} account={<Suspense><Account /></Suspense>} /></PageFade>;
}
