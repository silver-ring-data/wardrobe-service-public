// 계정과 권한 (docs/adr/0023). 로그인은 Supabase Auth가 맡고, 계정 종류는 accounts 표에 둔다.
// 이 파일은 proxy와 서버가 함께 쓰므로 DB를 부르지 않는다.

/** 계정 종류. store(매장 운영자)는 자리만 정한 종류라 DB가 아직 받지 않는다 */
export type AccountKind = 'admin' | 'personal' | 'demo' | 'store';
/** 화면과 서버 액션이 보는 권한. owner: 보고 고친다, guest: 보기만 한다 */
export type Role = 'owner' | 'guest';

/** 로그인이 필요한가. 키가 없는 로컬 모드는 예시 옷만 보이므로 잠그지 않는다. 배포에서 키가 빠지면 열어 두지 않고 실패한다 */
export function lockEnabled() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return true;
  if (process.env.VERCEL) throw new Error('SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다.');
  return false;
}

/**
 * 계정 종류 → 권한. 데이터마다 주인을 확인하는 일이 끝날 때까지 개인 사용자에게는 아무것도 열지 않는다.
 * 지금 열면 관리자의 옷장이 보인다 (이슈 #14)
 */
export function roleOf(kind: AccountKind | null): Role | null {
  if (kind === 'admin') return 'owner';
  if (kind === 'demo') return 'guest';
  return null;
}
