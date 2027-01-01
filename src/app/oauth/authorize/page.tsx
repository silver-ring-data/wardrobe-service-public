// MCP 연결 허용 화면. ChatGPT가 옷장에 연결할 때 관리자 계정을 한 번 확인한다.
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { checkAuthorize } from '@/lib/mcp/oauth';
import { mcpEnabled } from '@/lib/mcp/token';
import { ApproveForm } from './ApproveForm';

export const metadata: Metadata = { title: '연결 허용' };

type Params = Promise<Record<string, string | string[] | undefined>>;
const PASS = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state'] as const;

async function Connect({ searchParams }: { searchParams: Params }) {
  const raw = await searchParams;
  const p = Object.fromEntries(PASS.map(k => [k, typeof raw[k] === 'string' ? raw[k] : undefined])) as Record<string, string | undefined>;
  const { error, client } = mcpEnabled() ? await checkAuthorize(p) : { error: 'MCP 연결이 아직 준비되지 않았어요.', client: null };
  if (error || !client) return <p className="login-error" role="alert">{error}</p>;
  return (
    <>
      <p className="oauth-note">
        <strong>{client.n}</strong>({new URL(p.redirect_uri!).host})에서 옷장을 조회하고 옷·코디를 등록하려고 해요.<br />
        허용하시려면 관리자 계정으로 확인해 주세요.
      </p>
      <ApproveForm params={Object.fromEntries(Object.entries(p).filter((e): e is [string, string] => !!e[1]))} />
    </>
  );
}

export default function AuthorizePage({ searchParams }: { searchParams: Params }) {
  return (
    <main className="login-page">
      <span className="eyebrow">CONNECT</span>
      <h1 className="brand">MAISON EUN</h1>
      <Suspense><Connect searchParams={searchParams} /></Suspense>
    </main>
  );
}
