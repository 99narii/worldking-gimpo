-- 근태 관리: 01-schema.sql 적용 후 실행하세요. 다시 실행해도 기존 데이터는 유지됩니다.
-- 하루 1행에 그날 근무자 목록(entries)을 JSON 배열로 저장합니다. 화면에서 하루 단위로 한 번에 저장하기 때문입니다.
begin;
create table if not exists public.attendance_days (
  work_date date primary key check (work_date >= date '2000-01-01'),
  entries jsonb not null default '[]'::jsonb check (jsonb_typeof(entries) = 'array' and jsonb_array_length(entries) <= 100),
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references public.admin_users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.attendance_days enable row level security;
revoke all on table public.attendance_days from anon, authenticated;

-- 같은 날짜를 두 창에서 동시에 저장하면 revision으로 충돌을 감지합니다(SQLSTATE 40001).
create or replace function public.save_attendance_day(p_date date, p_entries jsonb, p_expected_revision integer, p_actor uuid)
returns void language plpgsql set search_path='' as $$
declare current_revision integer;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision < 0 then raise exception 'invalid revision' using errcode='23514'; end if;
  if jsonb_typeof(p_entries) <> 'array' then raise exception 'entries must be an array' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(7492, p_date - date '2000-01-01');
  select revision into current_revision from public.attendance_days where work_date=p_date for update;
  if coalesce(current_revision,0) <> p_expected_revision then raise exception 'attendance revision conflict' using errcode='40001'; end if;
  insert into public.attendance_days(work_date, entries, revision, updated_by)
  values(p_date, p_entries, 1, p_actor)
  on conflict(work_date) do update set entries=excluded.entries, revision=public.attendance_days.revision+1, updated_by=p_actor, updated_at=now();
end; $$;
revoke all on function public.save_attendance_day(date,jsonb,integer,uuid) from public, anon, authenticated;
grant execute on function public.save_attendance_day(date,jsonb,integer,uuid) to service_role;
grant select on table public.attendance_days to service_role;
commit;
