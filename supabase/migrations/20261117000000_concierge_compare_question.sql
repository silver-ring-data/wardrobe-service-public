-- 컨시어지: 상품 비교(compare)와 받은 제안에 이어서 묻기(question) 요청을 추가한다.
-- 질문은 input.parent_id로 원래 요청에 붙는다. 새 값만 추가하므로 기존 데이터와 지금 배포된 앱에 영향이 없다.
alter table public.ai_jobs drop constraint if exists ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check
  check (kind in ('purchase', 'outfit', 'look_image', 'model_samples', 'compare', 'question'));
