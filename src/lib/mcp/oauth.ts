import 'server-only';
// MCP 연결용 OAuth 공통 설정·검사. 주소 규칙은 MCP 인증 규격(RFC 8414, 9728, 7591)을 따른다.
import { verify } from './token';

export const SCOPE = 'wardrobe';
export const ACCESS_TTL = 60 * 60;            // 1시간
export const REFRESH_TTL = 60 * 60 * 24 * 60; // 60일
export const CODE_TTL = 120;                  // 2분

export type Client = { r: string[]; n: string };
export type Code = { c: string; r: string; ch: string };
export type Refresh = { c: string };

/** 요청이 들어온 사이트 주소 (배포·미리보기·로컬 모두) */
export const originOf = (req: Request) => new URL(req.url).origin;
export const resourceOf = (origin: string) => `${origin}/mcp`;

/** 로그인 후 돌아갈 주소. ChatGPT 주소만 허용하고, 테스트용으로 로컬 주소를 허용한다 */
export function allowedRedirect(raw: string) {
  try {
    const u = new URL(raw);
    if (u.hash) return false;
    if (u.protocol === 'http:') return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:') return false;
    return ['chatgpt.com', 'openai.com'].some(d => u.hostname === d || u.hostname.endsWith('.' + d));
  } catch {
    return false;
  }
}

export const clientOf = (clientId: string | null | undefined) => verify<Client>('client', clientId);

/** 인가 요청 값 검사. 문제가 있으면 오류 문구를, 없으면 null을 돌려준다 */
export async function checkAuthorize(p: Record<string, string | undefined>) {
  const client = await clientOf(p.client_id);
  if (!client) return { error: '등록되지 않은 연결 요청입니다.', client: null };
  if (!p.redirect_uri || !client.r.includes(p.redirect_uri)) return { error: '돌아갈 주소가 등록된 주소와 다릅니다.', client: null };
  if (p.response_type !== 'code') return { error: '지원하지 않는 응답 형식입니다.', client: null };
  if (!p.code_challenge || p.code_challenge_method !== 'S256') return { error: 'PKCE(S256) 값이 필요합니다.', client: null };
  return { error: null, client };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
