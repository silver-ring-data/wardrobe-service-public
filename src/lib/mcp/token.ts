import 'server-only';
// MCP 연결용 서명 토큰. DB에 저장하지 않고 HMAC 서명으로 검증한다.
// 서명 키는 APP_PASSWORD에서 만들므로, 비밀번호를 바꾸면 발급된 토큰이 모두 무효가 된다.

export type Kind = 'client' | 'code' | 'access' | 'refresh';

const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => Buffer.from(buf as ArrayBuffer).toString('base64url');

let cached: { pw: string; key: CryptoKey } | null = null;

/** APP_PASSWORD가 있어야 MCP 연결을 쓸 수 있다 */
export const mcpEnabled = () => !!process.env.APP_PASSWORD;

async function signingKey() {
  const pw = process.env.APP_PASSWORD;
  if (!pw) throw new Error('APP_PASSWORD가 설정되지 않아 MCP 연결을 사용할 수 없습니다.');
  if (cached?.pw === pw) return cached.key;
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const raw = await crypto.subtle.sign('HMAC', base, enc.encode('maison-eun-mcp-v1'));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  cached = { pw, key };
  return key;
}

/** 종류·내용·유효 시간(초)을 담은 토큰을 만든다 */
export async function sign(kind: Kind, data: Record<string, unknown>, ttlSec?: number) {
  const payload = { ...data, k: kind, ...(ttlSec ? { exp: Math.floor(Date.now() / 1000) + ttlSec } : {}) };
  const body = b64(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await signingKey(), enc.encode(body));
  return `${body}.${b64(sig)}`;
}

/** 서명·종류·만료를 확인하고 내용을 돌려준다. 맞지 않으면 null */
export async function verify<T extends Record<string, unknown>>(kind: Kind, token: string | null | undefined): Promise<T | null> {
  if (!token || !mcpEnabled()) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const ok = await crypto.subtle.verify('HMAC', await signingKey(), Buffer.from(sig, 'base64url'), enc.encode(body));
  if (!ok) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & { k?: string; exp?: number };
    if (payload.k !== kind) return null;
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/** PKCE S256: code_verifier의 SHA-256 해시(base64url) */
export async function pkceChallenge(verifier: string) {
  return b64(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
}
