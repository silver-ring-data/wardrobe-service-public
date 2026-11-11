// 비밀번호 잠금. APP_PASSWORD가 없으면(로컬 개발) 잠그지 않는다.
export const COOKIE = 'maison-auth';
export const lockEnabled = () => !!process.env.APP_PASSWORD;

/** 비밀번호에서 만든 쿠키 값 (HMAC-SHA256) */
export async function tokenFor(password: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('maison-eun-session-v1'));
  return Buffer.from(sig).toString('base64url');
}

export async function isValidToken(token: string | undefined) {
  if (!lockEnabled()) return true;
  if (!token) return false;
  const expected = await tokenFor(process.env.APP_PASSWORD!);
  if (token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
