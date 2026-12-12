// ChatGPT 연결용 MCP 서버 (Streamable HTTP, 세션 없이 요청마다 처리).
// 접근 토큰이 없거나 맞지 않으면 401과 함께 인증 안내 주소를 알려 준다.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { json, originOf, resourceOf } from '@/lib/mcp/oauth';
import { mcpEnabled, verify } from '@/lib/mcp/token';
import { buildServer } from '@/lib/mcp/tools';
import { adminAccount } from '@/lib/auth-server';
import { runAs } from '@/lib/supabase/owned';

export const maxDuration = 60;

function unauthorized(req: Request) {
  const meta = `${originOf(req)}/.well-known/oauth-protected-resource/mcp`;
  return json({ error: 'invalid_token', error_description: '인증이 필요합니다.' }, 401, {
    'WWW-Authenticate': `Bearer resource_metadata="${meta}", scope="wardrobe"`,
  });
}

export async function POST(req: Request) {
  if (!mcpEnabled()) return json({ error: 'MCP 연결이 설정되지 않았습니다.' }, 503);
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const access = await verify<{ aud: string; exp: number }>('access', token);
  if (!access || access.aud !== resourceOf(originOf(req))) return unauthorized(req);
  // 연결은 관리자 계정만 허용한다 (src/app/oauth/authorize/actions.ts). 도구는 그 계정의 옷장만 읽고 쓴다
  const account = await adminAccount();
  if (!account) return unauthorized(req);

  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return runAs(account, () => transport.handleRequest(req, { authInfo: { token: token!, clientId: 'chatgpt', scopes: ['wardrobe'], expiresAt: access.exp } }));
}

// 세션을 쓰지 않으므로 알림 스트림(GET)과 세션 종료(DELETE)는 지원하지 않는다.
const notAllowed = () => json({ error: '지원하지 않는 요청입니다.' }, 405, { Allow: 'POST' });
export const GET = notAllowed;
export const DELETE = notAllowed;
