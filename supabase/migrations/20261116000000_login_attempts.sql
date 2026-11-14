-- 비밀번호 시도 제한: IP(해시)별 실패 횟수와 잠금 시각. IP 원문은 저장하지 않는다.
create table public.login_attempts (
  key text primary key,
  fails integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- 서버(service role)만 접근한다.
alter table public.login_attempts enable row level security;
