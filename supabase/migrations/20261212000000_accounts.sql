-- 계정 나누기 1단계 (docs/adr/0023, 이슈 #14). 표와 칸을 더하기만 하므로 지금 화면 · 작업자에는 영향이 없다.
-- 예전 데이터를 관리자 것으로 적는 일과 owner를 필수로 바꾸는 일은 관리자 계정을 만든 뒤 다음 마이그레이션에서 한다.

-- 계정 종류. 로그인 · 비밀번호는 Supabase Auth(auth.users)가 맡고 여기에는 종류만 둔다.
-- 매장 운영자(store)는 자리만 정한 종류라 아직 넣지 않는다. 기능을 만들 때 이 제약에 더한다.
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  kind text not null check (kind in ('admin', 'personal', 'demo')),
  created_at timestamptz not null default now()
);
-- 관리자는 한 사람이다
create unique index accounts_one_admin on public.accounts (kind) where kind = 'admin';

-- 누구의 것인지. clothes · outfits · profile에는 처음부터 칸이 있다. consult_messages는 상담을 따라간다
alter table public.ai_jobs add column owner uuid references public.accounts (id);
alter table public.consults add column owner uuid references public.accounts (id);
create index ai_jobs_owner_idx on public.ai_jobs (owner, id);
create index consults_owner_idx on public.consults (owner, updated_at);
create index clothes_owner_idx on public.clothes (owner, id);
create index outfits_owner_idx on public.outfits (owner, created_at);

-- 시연용 계정에 공개할지. 새로 생긴 것은 공개하기 전까지 보이지 않는다
alter table public.clothes add column in_demo boolean not null default false;
alter table public.outfits add column in_demo boolean not null default false;
alter table public.consults add column in_demo boolean not null default false;

-- 사람마다 다른 상태(찜 · 수거함 · 책꽂이 권 · 표지 · 상담 보관 · 모델 얼굴 · 작업실 스위치). app_state를 대신한다.
-- 작업실 스위치도 사람마다 둔다: 작업자는 각자의 PC에서 돈다
create table public.account_state (
  owner uuid not null references public.accounts (id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner, key)
);

-- 관리자가 아닌 사람의 PC 작업자 토큰 (관리자의 것은 환경 변수 INBOX_TOKEN). 토큰은 적지 않고 SHA-256 해시만 둔다
create table public.worker_keys (
  token_hash text primary key,
  owner uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.worker_keys enable row level security;
alter table public.accounts enable row level security;
alter table public.account_state enable row level security;

-- 로그인한 사람은 자기 것을 읽기만 한다. 쓰기 정책은 두지 않는다: 쓰기는 서버가 값과 주인을 확인한 뒤 service role로 한다.
-- 시연용에 공개한 것도 여기서 열지 않는다: 행을 열면 메모 · 구매 정보까지 보이므로, 서버가 공개할 칸만 골라 보낸다.
create policy accounts_read_own on public.accounts for select to authenticated using (id = (select auth.uid()));
create policy clothes_read_own on public.clothes for select to authenticated using (owner = (select auth.uid()));
create policy outfits_read_own on public.outfits for select to authenticated using (owner = (select auth.uid()));
create policy profile_read_own on public.profile for select to authenticated using (owner = (select auth.uid()));
create policy ai_jobs_read_own on public.ai_jobs for select to authenticated using (owner = (select auth.uid()));
create policy consults_read_own on public.consults for select to authenticated using (owner = (select auth.uid()));
create policy account_state_read_own on public.account_state for select to authenticated using (owner = (select auth.uid()));
create policy consult_messages_read_own on public.consult_messages for select to authenticated
  using (exists (select 1 from public.consults c where c.id = consult_id and c.owner = (select auth.uid())));

-- Supabase는 새 표의 권한을 기본으로 넓게 열어 둘 수 있어, 모두 거둔 뒤 읽기만 준다
revoke all on public.accounts, public.clothes, public.outfits, public.profile, public.ai_jobs,
  public.consults, public.consult_messages, public.account_state, public.worker_keys, public.app_state, public.login_attempts from anon, authenticated;
grant select on public.accounts, public.clothes, public.outfits, public.profile, public.ai_jobs,
  public.consults, public.consult_messages, public.account_state to authenticated;
grant all on public.accounts, public.account_state, public.worker_keys to service_role;
