// 인가 서버 메타데이터 (RFC 8414). 등록·인가·토큰 주소와 지원 방식을 알려 준다.
import { json, originOf, SCOPE } from '@/lib/mcp/oauth';

export function GET(req: Request) {
  const origin = originOf(req);
  return json({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    scopes_supported: [SCOPE],
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
  });
}
