// MCP 보호 자원 메타데이터 (RFC 9728). /mcp 를 쓰려면 어느 인가 서버에서 토큰을 받는지 알려 준다.
import { json, originOf, resourceOf, SCOPE } from '@/lib/mcp/oauth';

export function GET(req: Request) {
  const origin = originOf(req);
  return json({
    resource: resourceOf(origin),
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Maison Eun 옷장',
  });
}
