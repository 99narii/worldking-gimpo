-- 직원 관리: 01-schema.sql 적용 후 실행하세요. 다시 실행해도 기존 데이터는 유지됩니다.
-- 연락처·계좌번호가 있으므로 anon/authenticated 접근을 막고, 관리자 세션을 확인한 Next.js 서버(service_role)만 읽고 씁니다.
begin;
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 30),
  role text not null default 'crew' check (role in ('crew','manager')),
  monthly_salary integer not null default 2156880 check (monthly_salary between 0 and 100000000),
  phone text not null default '' check (length(phone) <= 20),
  birth_date text not null default '' check (birth_date ~ '^([0-9]{6})?$'),
  work_days smallint[] not null default '{}' check (work_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  start_time time not null default '09:30',
  end_time time not null default '21:00',
  break_minutes integer not null default 60 check (break_minutes between 0 and 600),
  hourly_wage integer not null default 10320 check (hourly_wage between 0 and 1000000),
  hire_date date,
  leave_date date,
  bank text not null default '' check (length(bank) <= 20),
  account_number text not null default '' check (account_number ~ '^[0-9-]{0,30}$'),
  account_holder text not null default '' check (length(account_holder) <= 30),
  tax_type text not null default 'insurance' check (tax_type in ('insurance','business','daily','none')),
  contract_signed boolean not null default false,
  memo text not null default '' check (length(memo) <= 500),
  special_notes text not null default '' check (length(special_notes) <= 500),
  active boolean not null default true,
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time),
  check (leave_date is null or hire_date is null or leave_date >= hire_date)
);
-- 이전 버전의 07-staff.sql을 이미 실행한 경우를 위한 컬럼 추가
alter table public.staff add column if not exists hourly_wage integer not null default 10320 check (hourly_wage between 0 and 1000000);
alter table public.staff add column if not exists hire_date date;
alter table public.staff add column if not exists leave_date date;
alter table public.staff add column if not exists birth_date text not null default '' check (birth_date ~ '^([0-9]{6})?$');
alter table public.staff add column if not exists role text not null default 'crew' check (role in ('crew','manager'));
alter table public.staff add column if not exists monthly_salary integer not null default 2156880 check (monthly_salary between 0 and 100000000);
drop function if exists public.save_staff(uuid,text,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
create index if not exists staff_birth_date_idx on public.staff(birth_date) where birth_date <> '';
drop function if exists public.save_staff(uuid,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
drop function if exists public.save_staff(uuid,text,text,smallint[],time,time,integer,text,text,text,text,boolean,text,text,boolean,integer,uuid);
alter table public.staff enable row level security;
revoke all on table public.staff from anon, authenticated;
grant select on table public.staff to service_role;

create or replace function public.save_staff(
  p_id uuid, p_name text, p_role text, p_monthly_salary integer, p_phone text, p_birth_date text, p_work_days smallint[], p_start time, p_end time, p_break_minutes integer,
  p_hourly_wage integer, p_hire_date date, p_leave_date date,
  p_bank text, p_account_number text, p_account_holder text, p_tax_type text, p_contract boolean,
  p_memo text, p_special text, p_active boolean, p_expected_revision integer, p_actor uuid
) returns uuid language plpgsql set search_path='' as $$
declare current_revision integer; result uuid;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  if p_id is null then
    if p_expected_revision <> 0 then raise exception 'staff revision conflict' using errcode='40001'; end if;
    insert into public.staff(name,role,monthly_salary,phone,birth_date,work_days,start_time,end_time,break_minutes,hourly_wage,hire_date,leave_date,bank,account_number,account_holder,tax_type,contract_signed,memo,special_notes,active,updated_by)
    values(trim(p_name),p_role,p_monthly_salary,p_phone,p_birth_date,p_work_days,p_start,p_end,p_break_minutes,p_hourly_wage,p_hire_date,p_leave_date,p_bank,p_account_number,p_account_holder,p_tax_type,p_contract,p_memo,p_special,p_active,p_actor)
    returning id into result;
    return result;
  end if;
  select revision into current_revision from public.staff where id=p_id for update;
  if current_revision is null or current_revision <> p_expected_revision then raise exception 'staff revision conflict' using errcode='40001'; end if;
  update public.staff set name=trim(p_name),role=p_role,monthly_salary=p_monthly_salary,phone=p_phone,birth_date=p_birth_date,work_days=p_work_days,start_time=p_start,end_time=p_end,break_minutes=p_break_minutes,hourly_wage=p_hourly_wage,hire_date=p_hire_date,leave_date=p_leave_date,
    bank=p_bank,account_number=p_account_number,account_holder=p_account_holder,tax_type=p_tax_type,contract_signed=p_contract,
    memo=p_memo,special_notes=p_special,active=p_active,revision=revision+1,updated_by=p_actor,updated_at=now()
  where id=p_id;
  return p_id;
end; $$;
revoke all on function public.save_staff(uuid,text,text,integer,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid) from public, anon, authenticated;
grant execute on function public.save_staff(uuid,text,text,integer,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid) to service_role;
commit;
