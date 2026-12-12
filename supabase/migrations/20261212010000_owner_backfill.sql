-- 계정 나누기 2단계 (docs/adr/0023, 이슈 #14): 지금까지의 데이터를 관리자 것으로 적고, 주인을 필수로 바꾼다.
-- 관리자 계정을 accounts에 넣은 뒤, 주인을 확인하는 코드를 배포한 직후에 적용한다.
-- 먼저 적용하면 예전 코드가 주인 없이 저장하려다 실패하고, 늦게 적용하면 그동안 옷장이 비어 보인다(데이터는 그대로다).
do $$
declare
  admin uuid;
begin
  select id into admin from public.accounts where kind = 'admin';
  if admin is null then raise exception '관리자 계정이 없습니다. accounts에 admin을 먼저 넣어 주세요.'; end if;

  -- 지금 있는 옷과 룩북은 시연용에 공개한 채로 시작한다. 숨긴 옷과 상담은 공개하지 않는다 (설정의 「시연용 공개」에서 고친다)
  update public.clothes set owner = admin, in_demo = not hidden where owner is null;
  update public.outfits set owner = admin, in_demo = true where owner is null;
  update public.ai_jobs set owner = admin where owner is null;
  update public.consults set owner = admin where owner is null;
  -- 배포와 적용 사이에 화면 설정이 새로 저장됐으면 예전 행을 쓰고 새 행은 버린다 (한 사람에 한 행)
  if exists (select 1 from public.profile where owner is null) then
    delete from public.profile where owner = admin;
    update public.profile set owner = admin where owner is null;
  end if;

  -- app_state의 예전 값은 지우지 않는다(되돌릴 때 쓴다). 그사이 새로 저장된 값이 있으면 덮어쓰지 않는다
  insert into public.account_state (owner, key, value, updated_at)
    select admin, key, value, updated_at from public.app_state
    on conflict (owner, key) do nothing;
end $$;

alter table public.clothes alter column owner set not null, add constraint clothes_owner_fkey foreign key (owner) references public.accounts (id);
alter table public.outfits alter column owner set not null, add constraint outfits_owner_fkey foreign key (owner) references public.accounts (id);
alter table public.profile alter column owner set not null, add constraint profile_owner_fkey foreign key (owner) references public.accounts (id);
alter table public.ai_jobs alter column owner set not null;
alter table public.consults alter column owner set not null;
