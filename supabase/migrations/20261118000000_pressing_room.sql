-- 컨시어지 100 프레싱 룸: 새 옷 맡기기(상품컷 만들기)를 컨시어지 작업(pressing)으로 처리한다.
-- input.clothes_id가 대기열의 옷(clothes, prepared=false)을 가리킨다. 진행·실패가 컨시어지에 보이게 하려는 것이다.
-- 새 값만 추가하므로 기존 데이터와 지금 배포된 앱에 영향이 없다.
alter table public.ai_jobs drop constraint if exists ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check
  check (kind in ('purchase', 'outfit', 'look_image', 'model_samples', 'compare', 'question', 'pressing'));

-- 이미 대기열에 있는 옷(숨기지 않은 것)에도 맡김 작업을 만든다. 다시 실행해도 겹치지 않는다.
insert into public.ai_jobs (kind, input)
select 'pressing', jsonb_build_object('clothes_id', c.id, 'name', c.name, 'image', c.image)
from public.clothes c
where c.prepared = false and c.hidden = false and c.image like 'products/inbox/%'
  and not exists (select 1 from public.ai_jobs j where j.kind = 'pressing' and (j.input->>'clothes_id')::bigint = c.id);
