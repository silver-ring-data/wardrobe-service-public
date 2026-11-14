-- AI 작업함: 앱에서 넣은 AI 작업(살까 말까·코디 추천·코디 이미지)을 PC 자동 처리가 가져가 결과를 채운다.
-- 옷 등록(상품컷)은 clothes 행 자체를 대기 상태로 두므로 여기에 넣지 않는다.
create table public.ai_jobs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('purchase', 'outfit', 'look_image')),
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  input jsonb not null default '{}'::jsonb,
  -- 입력 사진 (Storage 경로, 없을 수 있다)
  image text,
  result jsonb,
  error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_jobs_status_idx on public.ai_jobs (status, id);

-- 앱 전체 상태 (key별 jsonb). ai: { enabled, worker_seen_at }
create table public.app_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.app_state (key, value) values ('ai', '{"enabled": true}'::jsonb);

-- 지금은 서버(service role)만 접근한다.
alter table public.ai_jobs enable row level security;
alter table public.app_state enable row level security;
