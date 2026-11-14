// 토큰 발급. 인가 코드(PKCE 확인) 또는 갱신 토큰을 받아 접근 토큰을 준다.
import { ACCESS_TTL, clientOf, json, originOf, REFRESH_TTL, resourceOf, SCOPE, type Code, type Refresh } from '@/lib/mcp/oauth';
import { mcpEnabled, pkceChallenge, sign, verify } from '@/lib/mcp/token';

const fail = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);

async function issue(req: Request, clientId: string) {
  const aud = resourceOf(originOf(req));
  return json({
    access_token: await sign('access', { aud }, ACCESS_TTL),
    token_type: 'Bearer',
    expires_in: ACCESS_TTL,
    refresh_token: await sign('refresh', { c: clientId }, REFRESH_TTL),
    scope: SCOPE,
  });
}

export async function POST(req: Request) {
  if (!mcpEnabled()) return fail('temporarily_unavailable', 'MCP 연결이 설정되지 않았습니다.', 503);
  let form: URLSearchParams;
  try { form = new URLSearchParams(await req.text()); } catch { return fail('invalid_request', '요청 본문을 읽지 못했습니다.'); }
  const grant = form.get('grant_type'), clientId = form.get('client_id') || '';
  if (!(await clientOf(clientId))) return fail('invalid_client', '등록되지 않은 클라이언트입니다.', 401);

  if (grant === 'authorization_code') {
    const code = await verify<Code>('code', form.get('code'));
    if (!code || code.c !== clientId || code.r !== form.get('redirect_uri')) return fail('invalid_grant', '인가 코드가 맞지 않거나 만료되었습니다.');
    const verifier = form.get('code_verifier') || '';
    if (!verifier || (await pkceChallenge(verifier)) !== code.ch) return fail('invalid_grant', 'PKCE 확인에 실패했습니다.');
    return issue(req, clientId);
  }
  if (grant === 'refresh_token') {
    const refresh = await verify<Refresh>('refresh', form.get('refresh_token'));
    if (!refresh || refresh.c !== clientId) return fail('invalid_grant', '갱신 토큰이 맞지 않거나 만료되었습니다.');
    return issue(req, clientId);
  }
  return fail('unsupported_grant_type', '지원하지 않는 grant_type 입니다.');
}
