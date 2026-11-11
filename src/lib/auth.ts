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

export type Role = 'owner' | 'guest';

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** 쿠키 값 → 권한. owner: APP_PASSWORD, guest: GUEST_PASSWORD(구경만) */
export async function roleOf(token: string | undefined): Promise<Role | null> {
  if (!lockEnabled()) return 'owner';
  if (!token) return null;
  if (same(token, await tokenFor(process.env.APP_PASSWORD!))) return 'owner';
  const guest = process.env.GUEST_PASSWORD;
  if (guest && guest !== process.env.APP_PASSWORD && same(token, await tokenFor(guest))) return 'guest';
  return null;
}
