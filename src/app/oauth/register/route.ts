// 클라이언트 동적 등록 (RFC 7591). 등록 정보는 저장하지 않고 서명한 client_id 안에 담는다.
import { allowedRedirect, json } from '@/lib/mcp/oauth';
import { mcpEnabled, sign } from '@/lib/mcp/token';

export async function POST(req: Request) {
  if (!mcpEnabled()) return json({ error: 'temporarily_unavailable', error_description: 'MCP 연결이 설정되지 않았습니다.' }, 503);
  let body: { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown };
  try { body = await req.json(); } catch { return json({ error: 'invalid_client_metadata', error_description: 'JSON 본문이 필요합니다.' }, 400); }

  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
  if (!uris.length || uris.length > 5 || !uris.every(allowedRedirect)) {
    return json({ error: 'invalid_redirect_uri', error_description: '허용되지 않은 돌아갈 주소입니다.' }, 400);
  }
  const name = typeof body.client_name === 'string' ? body.client_name.slice(0, 80) : 'MCP 클라이언트';
  const clientId = await sign('client', { r: uris, n: name });
  return json({
    client_id: clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: name,
    redirect_uris: uris,
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
  }, 201);
}
