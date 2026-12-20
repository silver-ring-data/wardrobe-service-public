import 'server-only';
// 사람마다 주인이 있는 데이터로 가는 하나뿐인 길 (docs/adr/0023).
// 서버는 service role 키로 DB를 부르므로 RLS가 걸리지 않는다. 그래서 여기서 모든 읽기 · 고치기 · 지우기에 주인 조건을 붙이고,
// 새로 넣는 것에는 주인을 적는다. 사진은 경로로 주인을 가린다. 이 파일 밖에서 adminClient를 부르면 ESLint가 막는다.
import { AsyncLocalStorage } from 'node:async_hooks';
import { getAccount, type Account } from '@/lib/auth-server';
import { roleOf } from '@/lib/auth';
import { adminClient, BUCKET } from './admin';

type OwnedTable = 'clothes' | 'outfits' | 'profile' | 'ai_jobs' | 'consults' | 'account_state';
type Row = Record<string, unknown> & { owner?: never };
type SelectOptions = { head?: boolean; count?: 'exact' | 'planned' | 'estimated' };

// 칸 이름까지 타입으로 따지면 컴파일이 지나치게 무거워, 읽은 행은 타입 없이 돌려주고 부르는 쪽이 모양을 적는다
const untyped = (client: ReturnType<typeof adminClient>) => client.from('clothes').select('*'); // eslint-disable-line @typescript-eslint/no-unused-vars
type Select = ReturnType<typeof untyped>;

const acting = new AsyncLocalStorage<Account>();
/** 쿠키가 없는 요청(PC 작업자 · ChatGPT)을 토큰으로 확인한 계정으로 처리한다 */
export const runAs = <T>(account: Account, fn: () => Promise<T>): Promise<T> => acting.run(account, fn);

/** 이 요청을 맡은 계정. 알 수 없으면 아무 데이터도 열지 않고 실패한다 */
export async function currentAccount(): Promise<Account> {
  const account = acting.getStore() ?? await getAccount();
  if (!account || !roleOf(account.kind)) throw new Error('계정을 확인하지 못해 데이터를 열지 않습니다.');
  return account;
}

const OWNER_IN_PATH = /^products\/[a-z]+\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//;
/** 이 사진이 그 계정의 것인가. 경로에 주인이 없는 사진은 계정을 나누기 전에 올린 관리자의 것이다 */
export function ownsFile(account: Account, path: string) {
  if (!path.startsWith('products/') || path.includes('..')) return false;
  const owner = OWNER_IN_PATH.exec(path)?.[1];
  return owner ? owner === account.id : account.kind === 'admin';
}

/** 모든 계정이 함께 읽는 사진: 샘플 옷 (src/lib/samples.ts). 읽기와 복사만 되고, 올리기 · 지우기는 앱에서 하지 않는다 */
export const isShared = (path: string) => /^products\/samples\/[a-z-]+\.webp$/.test(path);

const denied = { data: null, error: { message: '이 계정의 사진이 아닙니다.' } };

export async function ownedDb() {
  const me = await currentAccount();
  const client = adminClient();
  const bucket = client.storage.from(BUCKET);
  /** 시연용 계정은 보기만 한다. 서버 액션의 isOwner()가 먼저 막고, 빠뜨렸을 때 여기서 막는다 */
  const writable = () => { if (roleOf(me.kind) !== 'owner') throw new Error('보기만 하는 계정은 데이터를 바꿀 수 없습니다.'); };
  return {
    from(table: OwnedTable) {
      return {
        select: (columns: string, options?: SelectOptions) => client.from(table).select(columns, options).eq('owner', me.id) as unknown as Select,
        insert: (row: Row) => { writable(); return client.from(table).insert({ ...row, owner: me.id }); },
        update: (patch: Row) => { writable(); return client.from(table).update(patch).eq('owner', me.id); },
        delete: () => { writable(); return client.from(table).delete().eq('owner', me.id); },
      };
    },
    /** 이 계정의 상태 한 칸을 통째로 바꾼다 (account_state) */
    putState: (key: string, value: unknown) => {
      writable();
      return client.from('account_state').upsert({ owner: me.id, key, value, updated_at: new Date().toISOString() });
    },
    /** 이 계정 상담들의 말을 읽는다. 표에 주인 칸이 없어 상담의 주인으로 거른다 */
    messages: (columns: string, consultIds: number[]) =>
      client.from('consult_messages').select(`${columns},consults!inner(owner)`).in('consult_id', consultIds).eq('consults.owner', me.id) as unknown as Select,
    /** 이 계정의 상담에 말을 더한다. 남의 상담이면 실패한다 */
    async addMessages(consultId: number, rows: (Record<string, unknown> & { consult_id?: never })[]) {
      writable();
      const { data, error } = await client.from('consults').select('id').eq('id', consultId).eq('owner', me.id).maybeSingle();
      if (error || !data) throw new Error(`이 계정의 상담이 아닙니다: ${consultId}`);
      return client.from('consult_messages').insert(rows.map(r => ({ ...r, consult_id: consultId }))).select('id');
    },
    /** 이 계정의 상담에 있는 말 하나의 data를 바꾼다. 남의 상담이면 실패한다 */
    async updateMessage(consultId: number, id: number, data: Record<string, unknown>) {
      writable();
      const { data: mine, error } = await client.from('consults').select('id').eq('id', consultId).eq('owner', me.id).maybeSingle();
      if (error || !mine) throw new Error(`이 계정의 상담이 아닙니다: ${consultId}`);
      return client.from('consult_messages').update({ data }).eq('id', id).eq('consult_id', consultId);
    },
    /** 새 사진을 둘 경로. folder는 'products/user/'처럼 끝에 /를 붙인 자리다 */
    path: (folder: string, file: string) => `${folder}${me.id}/${file}`,
    files: {
      download: async (path: string) => (ownsFile(me, path) || isShared(path) ? bucket.download(path) : denied),
      upload: async (path: string, body: Blob | Buffer, options: { contentType: string }) => {
        writable();
        if (OWNER_IN_PATH.exec(path)?.[1] !== me.id) throw new Error('새 사진의 경로에 주인이 없습니다.');
        return bucket.upload(path, body, options);
      },
      copy: async (from: string, to: string) => {
        writable();
        if (OWNER_IN_PATH.exec(to)?.[1] !== me.id) throw new Error('새 사진의 경로에 주인이 없습니다.');
        return ownsFile(me, from) || isShared(from) ? bucket.copy(from, to) : denied;
      },
      remove: async (paths: string[]) => {
        writable();
        const mine = paths.filter(p => ownsFile(me, p) && !isShared(p));
        if (mine.length < paths.length) console.error('[owned] 이 계정의 것이 아닌 사진은 지우지 않았습니다.');
        return mine.length ? bucket.remove(mine) : { data: [], error: null };
      },
    },
  };
}

/** 이 계정의 상태 한 칸을 읽는다: 찜 · 수거함 · 책꽂이 권 · 표지 · 상담 보관 · 모델 얼굴 · 작업실 스위치. 없으면 빈 값 */
export async function readState<T extends object>(key: string): Promise<Partial<T>> {
  const { data, error } = await (await ownedDb()).from('account_state').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(`계정 상태(${key})를 읽지 못했습니다: ${error.message}`);
  return ((data as { value?: unknown } | null)?.value ?? {}) as Partial<T>;
}
export const writeState = async (key: string, value: unknown) => (await ownedDb()).putState(key, value);
