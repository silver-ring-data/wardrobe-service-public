-- 룩북 코디의 예시 옷 (docs/adr/0017, src/lib/example-items.ts). 옷장에 없는 옷을 [{ slot, name }] 글자로만 담는다.
-- 값이 있으면 룩북에 「예시 옷 포함」 딱지가 붙는다. 칸만 더하므로 기존 코디에는 영향이 없다.
alter table public.outfits add column if not exists extras jsonb;
