-- 착샷: 룩북 코디에 착샷 이미지를 붙이고, 매장 모델 얼굴 샘플 작업을 추가한다.
-- 새 칸·새 값만 추가하므로 기존 데이터와 지금 배포된 앱에 영향이 없다.
alter table public.outfits add column if not exists image text;

alter table public.ai_jobs drop constraint if exists ai_jobs_kind_check;
alter table public.ai_jobs add constraint ai_jobs_kind_check
  check (kind in ('purchase', 'outfit', 'look_image', 'model_samples'));
