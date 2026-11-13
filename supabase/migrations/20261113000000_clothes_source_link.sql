-- 쇼핑몰 링크로 등록한 옷을 구분하기 위해 clothes.source에 'link'를 허용한다.
-- 기존 값('ably', 'photo')은 그대로 유효하므로 앱 배포 전에 적용해도 안전하다.
alter table public.clothes drop constraint if exists clothes_source_check;
alter table public.clothes add constraint clothes_source_check check (source in ('ably', 'photo', 'link'));
