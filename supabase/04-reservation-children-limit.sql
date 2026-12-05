-- 기존 01-schema.sql을 적용한 프로젝트에 실행하세요. 보호자 제한은 유지합니다.
begin;
alter table public.reservations drop constraint if exists reservations_children_check;
alter table public.reservations add constraint reservations_children_check check (children between 1 and 200);
commit;
