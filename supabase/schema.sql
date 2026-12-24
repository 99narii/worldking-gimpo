-- ============================================================================
--  월드킹 김포점 Supabase 전체 설정 (이 파일 하나로 모든 기능)
--  Supabase → SQL Editor → New query → 전체 붙여넣기 → Run (아무것도 선택하지 않은 상태)
--
--  · 새 프로젝트에서도, 이미 설정된 프로젝트에서도 다시 실행해도 안전합니다. (데이터 유지)
--  · 관리자 계정 만들기는 admin-account.sql 을 따로 실행합니다.
--
--  화면 ↔ 테이블
--    관리자 로그인·권한(대표/매니저)  admin_users, authenticate_admin
--    매출·정산                       daily_sales, save_daily_sale, sales_summary
--    직원 관리 / 직원 스케줄(/schedule) staff, save_staff
--    근태 관리                        attendance_days, save_attendance_day
--    예약(단체·룸) / 예약 관리          reservations, book_reservation, set_reservation_status, update_reservation, set_reservation_full_rental
--    특별한 즐거움 - 소식·이벤트, 메인 팝업  notices, events, popups, content_revision, save_site_content
--    이벤트·팝업 이미지               Storage 버킷 site-media (공개 읽기, 업로드는 서버만)
--    전자 근로계약서(/contract)       contract_links, staff_contracts, issue_contract_link, sign_staff_contract, 비공개 버킷 contracts
--    급여명세서(관리자 급여 탭 → /schedule) payslips, save_payslip, delete_payslip
--    변경 기록                        audit_logs (비밀번호·연락처·이름 제외)
--  메인 히어로·놀이공간 사진은 코드(app/lib/site-data.ts, public/)에 고정되어 DB를 쓰지 않습니다.
--
--  보안: 모든 테이블 RLS + anon/authenticated 접근 차단. Next.js 서버(service_role)만 읽고 씁니다.
-- ============================================================================
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ─────────────────────────────────────────────
-- 1. 공통: updated_at 자동 갱신
-- ─────────────────────────────────────────────
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at := now(); return new; end; $$;

-- ─────────────────────────────────────────────
-- 2. 관리자 계정 (대표 owner / 매니저 manager)
--    owner만 직원 관리·근태 관리를 볼 수 있습니다(앱에서 확인).
-- ─────────────────────────────────────────────
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-zA-Z0-9_.-]{3,40}$'),
  password_hash text not null,
  display_name text not null default '관리자',
  role text not null default 'manager',
  enabled boolean not null default true,
  session_version uuid not null default gen_random_uuid(),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_users add column if not exists role text not null default 'manager';
alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users add constraint admin_users_role_check check (role in ('owner','manager'));

-- 비밀번호·아이디 변경, 계정 끄기 → 기존 로그인 세션 즉시 무효화
create or replace function public.rotate_admin_session() returns trigger language plpgsql set search_path='' as $$
begin
  if new.password_hash is distinct from old.password_hash or new.enabled is distinct from old.enabled or new.username is distinct from old.username then
    new.session_version := gen_random_uuid(); new.failed_attempts := 0; new.locked_until := null;
  end if;
  return new;
end; $$;
drop trigger if exists admin_session_rotation on public.admin_users;
create trigger admin_session_rotation before update on public.admin_users for each row execute function public.rotate_admin_session();

-- 아이디/비밀번호 확인. 5회 실패 시 15분 잠금.
create or replace function public.authenticate_admin(p_username text,p_password text)
returns table(id uuid,username text,session_version uuid)
language plpgsql security definer set search_path='' as $$
declare account public.admin_users%rowtype;
begin
  if p_username is null or p_password is null or length(p_username) > 40 or octet_length(p_password) > 72 or length(p_password) < 1 then return; end if;
  select * into account from public.admin_users a where a.username=p_username for update;
  if not found then perform extensions.crypt(p_password,extensions.gen_salt('bf',10)); return; end if;
  if not account.enabled or account.locked_until > now() then return; end if;
  if extensions.crypt(p_password,account.password_hash) <> account.password_hash then
    update public.admin_users a set failed_attempts=(case when account.locked_until is not null then 1 else account.failed_attempts+1 end),
      locked_until=(case when (case when account.locked_until is not null then 1 else account.failed_attempts+1 end) >= 5 then now()+interval '15 minutes' else null end)
      where a.id=account.id;
    return;
  end if;
  update public.admin_users a set failed_attempts=0,locked_until=null,last_login_at=now() where a.id=account.id;
  return query select account.id,account.username,account.session_version;
end; $$;

-- ─────────────────────────────────────────────
-- 3. 매출·정산 (날짜별 1행, 다른 창 수정 충돌 방지)
-- ─────────────────────────────────────────────
create table if not exists public.daily_sales (
  sale_date date primary key check (sale_date >= date '2000-01-01'),
  card bigint not null default 0 check (card between 0 and 1000000000),
  cash bigint not null default 0 check (cash between 0 and 1000000000),
  transfer bigint not null default 0 check (transfer between 0 and 1000000000),
  other bigint not null default 0 check (other between 0 and 1000000000),
  refund bigint not null default 0 check (refund between 0 and 1000000000),
  gross_amount bigint generated always as (card + cash + transfer + other) stored,
  net_amount bigint generated always as (card + cash + transfer + other - refund) stored,
  note text not null default '' check (length(note) <= 1000),
  revision integer not null default 1 check (revision > 0),
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create or replace function public.save_daily_sale(p_date date,p_card bigint,p_cash bigint,p_transfer bigint,p_other bigint,p_refund bigint,p_note text,p_expected_revision integer,p_actor uuid)
returns void language plpgsql set search_path='' as $$
declare current_revision integer;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  if p_expected_revision is null or p_expected_revision < 0 then raise exception 'invalid revision' using errcode='23514'; end if;
  if p_date > (now() at time zone 'Asia/Seoul')::date then raise exception 'future sales date' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(7491,p_date-date '2000-01-01');
  select revision into current_revision from public.daily_sales where sale_date=p_date for update;
  if coalesce(current_revision,0) <> p_expected_revision then raise exception 'sales revision conflict' using errcode='40001'; end if;
  insert into public.daily_sales(sale_date,card,cash,transfer,other,refund,note,revision,updated_by)
  values(p_date,p_card,p_cash,p_transfer,p_other,p_refund,coalesce(p_note,''),1,p_actor)
  on conflict(sale_date) do update set card=excluded.card,cash=excluded.cash,transfer=excluded.transfer,other=excluded.other,refund=excluded.refund,note=excluded.note,revision=public.daily_sales.revision+1,updated_by=p_actor;
end; $$;

-- SQL Editor에서 쓰는 집계(일/주/월/요일/연도). 예) select * from sales_summary('month','2026-01-01','2026-12-31');
create or replace function public.sales_summary(p_group text,p_from date,p_to date)
returns table(period_key text,period_label text,gross bigint,refund bigint,net bigint,recorded_days bigint,average_net numeric)
language plpgsql stable set search_path='' as $$
begin
  if p_group is null or p_group not in ('day','week','month','weekday','year') or p_from>p_to or p_from is null or p_to is null then raise exception 'invalid summary range/group' using errcode='22023'; end if;
  return query
  with base as (
    select s.*, case p_group when 'day' then to_char(s.sale_date,'YYYY-MM-DD') when 'week' then to_char(date_trunc('week',s.sale_date::timestamp),'YYYY-MM-DD') when 'month' then to_char(s.sale_date,'YYYY-MM') when 'year' then to_char(s.sale_date,'YYYY') else extract(isodow from s.sale_date)::integer::text end as bucket
    from public.daily_sales s where s.sale_date between p_from and p_to
  ), grouped as (
    select b.bucket,sum(b.gross_amount)::bigint g,sum(b.refund)::bigint r,sum(b.net_amount)::bigint n,count(*) d,round(avg(b.net_amount),0) a from base b group by b.bucket
  ), keys as (
    select g.bucket from grouped g where p_group<>'weekday'
    union all select generate_series(1,7)::text where p_group='weekday'
  )
  select k.bucket,case when p_group='weekday' then (array['월요일','화요일','수요일','목요일','금요일','토요일','일요일'])[k.bucket::integer] when p_group='week' then k.bucket||' ~ '||to_char(k.bucket::date+6,'MM-DD') else k.bucket end,
    coalesce(g.g,0)::bigint,coalesce(g.r,0)::bigint,coalesce(g.n,0)::bigint,coalesce(g.d,0)::bigint,coalesce(g.a,0)
  from keys k left join grouped g on g.bucket=k.bucket order by k.bucket;
end; $$;

-- ─────────────────────────────────────────────
-- 4. 직원 관리 (연락처·계좌 포함 → 서버 전용). /schedule 직원 로그인도 이 표의 생년월일을 씁니다.
-- ─────────────────────────────────────────────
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
  hourly_wage integer not null default 10700 check (hourly_wage between 0 and 1000000),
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
alter table public.staff add column if not exists hourly_wage integer not null default 10700 check (hourly_wage between 0 and 1000000);
alter table public.staff alter column hourly_wage set default 10700;  -- 최저시급(app/lib/staff.ts MINIMUM_WAGE와 같게)
alter table public.staff add column if not exists hire_date date;
alter table public.staff add column if not exists leave_date date;
alter table public.staff add column if not exists birth_date text not null default '' check (birth_date ~ '^([0-9]{6})?$');
alter table public.staff add column if not exists role text not null default 'crew' check (role in ('crew','manager'));
alter table public.staff add column if not exists monthly_salary integer not null default 2156880 check (monthly_salary between 0 and 100000000);
-- 요일별 근무 시간 {"1":{"start":"10:00","end":"14:00","breakMinutes":0}, ...}. 비어 있으면 모든 요일 start_time~end_time
alter table public.staff add column if not exists day_shifts jsonb not null default '{}'::jsonb check (jsonb_typeof(day_shifts) = 'object');
-- 크루 근무 구분(평일/주말)과 타임(오픈/미들/마감/all). 비어 있으면 미지정
alter table public.staff add column if not exists crew_days text not null default '' check (crew_days in ('','weekday','weekend'));
alter table public.staff add column if not exists crew_shift text not null default '' check (crew_shift in ('','open','middle','close','all'));
-- 주소·전자 근로계약서 서명 시각
alter table public.staff add column if not exists address text not null default '' check (length(address) <= 200);
alter table public.staff add column if not exists contract_signed_at timestamptz;
drop function if exists public.save_staff(uuid,text,text,text,text,integer,text,text,smallint[],time,time,integer,jsonb,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
drop function if exists public.save_staff(uuid,text,text,integer,text,text,smallint[],time,time,integer,jsonb,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
drop function if exists public.save_staff(uuid,text,text,integer,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
drop function if exists public.save_staff(uuid,text,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
create index if not exists staff_birth_date_idx on public.staff(birth_date) where birth_date <> '';
drop function if exists public.save_staff(uuid,text,text,smallint[],time,time,integer,integer,date,date,text,text,text,text,boolean,text,text,boolean,integer,uuid);
drop function if exists public.save_staff(uuid,text,text,smallint[],time,time,integer,text,text,text,text,boolean,text,text,boolean,integer,uuid);
alter table public.staff enable row level security;
revoke all on table public.staff from anon, authenticated;
grant select on table public.staff to service_role;

create or replace function public.save_staff(
  p_id uuid, p_name text, p_role text, p_crew_days text, p_crew_shift text, p_monthly_salary integer, p_phone text, p_birth_date text, p_work_days smallint[], p_start time, p_end time, p_break_minutes integer,
  p_day_shifts jsonb, p_hourly_wage integer, p_hire_date date, p_leave_date date,
  p_bank text, p_account_number text, p_account_holder text, p_tax_type text, p_contract boolean,
  p_address text, p_memo text, p_special text, p_active boolean, p_expected_revision integer, p_actor uuid
) returns uuid language plpgsql set search_path='' as $$
declare current_revision integer; result uuid;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  if p_id is null then
    if p_expected_revision <> 0 then raise exception 'staff revision conflict' using errcode='40001'; end if;
    insert into public.staff(name,role,crew_days,crew_shift,monthly_salary,phone,birth_date,work_days,start_time,end_time,break_minutes,day_shifts,hourly_wage,hire_date,leave_date,bank,account_number,account_holder,tax_type,contract_signed,address,memo,special_notes,active,updated_by)
    values(trim(p_name),p_role,coalesce(p_crew_days,''),coalesce(p_crew_shift,''),p_monthly_salary,p_phone,p_birth_date,p_work_days,p_start,p_end,p_break_minutes,coalesce(p_day_shifts,'{}'::jsonb),p_hourly_wage,p_hire_date,p_leave_date,p_bank,p_account_number,p_account_holder,p_tax_type,p_contract,coalesce(p_address,''),p_memo,p_special,p_active,p_actor)
    returning id into result;
    return result;
  end if;
  select revision into current_revision from public.staff where id=p_id for update;
  if current_revision is null or current_revision <> p_expected_revision then raise exception 'staff revision conflict' using errcode='40001'; end if;
  update public.staff set name=trim(p_name),role=p_role,crew_days=coalesce(p_crew_days,''),crew_shift=coalesce(p_crew_shift,''),monthly_salary=p_monthly_salary,phone=p_phone,birth_date=p_birth_date,work_days=p_work_days,start_time=p_start,end_time=p_end,break_minutes=p_break_minutes,day_shifts=coalesce(p_day_shifts,'{}'::jsonb),hourly_wage=p_hourly_wage,hire_date=p_hire_date,leave_date=p_leave_date,
    bank=p_bank,account_number=p_account_number,account_holder=p_account_holder,tax_type=p_tax_type,contract_signed=p_contract,address=coalesce(p_address,''),
    memo=p_memo,special_notes=p_special,active=p_active,revision=revision+1,updated_by=p_actor,updated_at=now()
  where id=p_id;
  return p_id;
end; $$;
revoke all on function public.save_staff(uuid,text,text,text,text,integer,text,text,smallint[],time,time,integer,jsonb,integer,date,date,text,text,text,text,boolean,text,text,text,boolean,integer,uuid) from public, anon, authenticated;
grant execute on function public.save_staff(uuid,text,text,text,text,integer,text,text,smallint[],time,time,integer,jsonb,integer,date,date,text,text,text,text,boolean,text,text,text,boolean,integer,uuid) to service_role;

-- ─────────────────────────────────────────────
-- 5. 근태 관리 (하루 1행, 근무자 목록 JSON)
-- ─────────────────────────────────────────────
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

-- ─────────────────────────────────────────────
-- 6. 예약 (단체 예약 · 룸 예약)
--    단체: 10:00~17:30 시작, 2시간 이용. 시작 시각에 이용 중인 어린이 200명 이상이면 마감.
--    룸  : 파티룸만 예약(미니룸은 현장 판매만, 예전 미니룸 예약 데이터는 유지), 10:00~20:30, 30분 단위, 최소 2시간, 시간이 겹치면 불가.
--    전체 대관: 관리자가 단체 예약을 확정할 때 체크(full_rental). 예약 달력에 '전체 대관'으로 표시.
--    인원: 어린이 3~200명, 보호자 1~99명.  (규칙은 app/lib/reservation-capacity.ts 와 같습니다)
--    상태: 예약 신청(pending) → 예약 확정(confirmed) → 이용 완료(completed) / 취소(cancelled)
-- ─────────────────────────────────────────────
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique default gen_random_uuid(),
  visit_date date not null,
  visit_time time not null,
  end_time time,
  visitor_name text not null check (length(trim(visitor_name)) between 1 and 30),
  phone text not null check (phone ~ '^01[016789][0-9]{7,8}$'),
  children integer not null check (children between 1 and 200),
  adults integer not null,
  reservation_type text not null check (reservation_type in ('visit','group','party')),
  party_room text,
  status text not null default 'pending' check (status in ('pending','confirmed','completed','cancelled')),
  consent_at timestamptz not null, consent_version text not null default 'v1',
  confirmed_at timestamptz, completed_at timestamptz, cancelled_at timestamptz,
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- 예전 구조 정리(타임슬롯 표·파티룸 표 연결 제거) 후 지금 화면에 맞는 칸·제약 추가
alter table public.reservations drop constraint if exists reservations_visit_time_fkey;
alter table public.reservations drop column if exists party_room_id;
alter table public.reservations add column if not exists end_time time;
alter table public.reservations add column if not exists party_room text;
alter table public.reservations add column if not exists full_rental boolean not null default false;
alter table public.reservations drop constraint if exists reservations_adults_check;
alter table public.reservations add constraint reservations_adults_check check (adults between 1 and 99);
alter table public.reservations drop constraint if exists reservations_time_step_check;
alter table public.reservations add constraint reservations_time_step_check check (extract(second from visit_time) = 0 and extract(minute from visit_time) in (0,30));
alter table public.reservations drop constraint if exists reservations_room_check;
alter table public.reservations add constraint reservations_room_check check (
  (reservation_type <> 'party' and party_room is null and end_time is null)
  or (reservation_type = 'party' and party_room in ('미니룸1','미니룸2','미니룸3','미니룸4','파티룸') and end_time > visit_time)
);
create index if not exists reservations_date_idx on public.reservations(visit_date,visit_time,status);
create index if not exists reservation_pending_idx on public.reservations(created_at) where status='pending';

-- 상태 흐름 검사 + 처리 시각 기록
create or replace function public.guard_reservation_status() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.status <> 'pending' then raise exception 'new reservations must be pending' using errcode='23514'; end if;
  elsif new.status is distinct from old.status then
    if not ((old.status='pending' and new.status in ('confirmed','cancelled')) or (old.status='confirmed' and new.status in ('completed','cancelled'))) then
      raise exception 'invalid reservation transition' using errcode='23514';
    end if;
    if new.status='confirmed' then new.confirmed_at:=now();
    elsif new.status='completed' then new.completed_at:=now();
    elsif new.status='cancelled' then new.cancelled_at:=now(); end if;
  end if;
  return new;
end; $$;
drop trigger if exists reservation_status_guard on public.reservations;
create trigger reservation_status_guard before insert or update on public.reservations for each row execute function public.guard_reservation_status();

-- 손님 예약 접수. 같은 날짜 접수를 잠금으로 줄 세워 동시에 신청해도 정원·룸이 초과되지 않습니다.
-- 오류 문구(23514/P0001)는 그대로 손님 화면에 보여 줍니다.
create or replace function public.book_reservation(
  p_request_id uuid, p_date date, p_time time, p_end time, p_name text, p_phone text,
  p_children integer, p_adults integer, p_type text, p_room text, p_consent boolean
) returns uuid language plpgsql set search_path='' as $$
declare
  result uuid;
  today date := (now() at time zone 'Asia/Seoul')::date;
  occupied integer;
begin
  select id into result from public.reservations where request_id=p_request_id;
  if result is not null then return result; end if; -- 같은 요청을 두 번 보내도 한 건만
  if not coalesce(p_consent,false) then raise exception '개인정보 수집 및 이용 동의가 필요합니다.' using errcode='23514'; end if;
  if p_date < today or p_date > today+180 then raise exception '예약할 수 없는 날짜입니다.' using errcode='23514'; end if;
  if p_type not in ('group','party') then raise exception '예약 종류를 확인해 주세요.' using errcode='23514'; end if;
  if p_children is null or p_children < 3 or p_children > 200 then raise exception '어린이 인원은 3~200명으로 입력해 주세요.' using errcode='23514'; end if;
  if p_adults is null or p_adults < 1 or p_adults > 99 then raise exception '보호자 인원은 1~99명으로 입력해 주세요.' using errcode='23514'; end if;
  if extract(minute from p_time) not in (0,30) or extract(second from p_time) <> 0 then raise exception '시간은 30분 단위로 골라 주세요.' using errcode='23514'; end if;

  perform pg_advisory_xact_lock(7494, p_date - date '2000-01-01');

  if p_type = 'group' then
    if p_time < time '10:00' or p_time > time '17:30' then raise exception '단체 예약은 10:00~17:30 사이에 시작해 주세요.' using errcode='23514'; end if;
    p_room := null; p_end := null;
  else
    if p_room is null or p_room <> '파티룸' then raise exception '미니룸은 예약 없이 현장에서만 이용할 수 있어요. 파티룸으로 예약해 주세요.' using errcode='23514'; end if;
    if p_end is null or extract(minute from p_end) not in (0,30) or p_time < time '10:00' or p_end > time '20:30' or p_end <= p_time then
      raise exception '룸 이용 시간은 10:00~20:30 사이에서 30분 단위로 골라 주세요.' using errcode='23514';
    end if;
    if p_end - p_time < interval '2 hours' then raise exception '룸은 최소 2시간부터 예약할 수 있어요.' using errcode='23514'; end if;
    if exists(
      select 1 from public.reservations r
      where r.visit_date=p_date and r.status <> 'cancelled' and r.reservation_type='party' and r.party_room=p_room
        and r.visit_time < p_end and p_time < coalesce(r.end_time, r.visit_time + interval '2 hours')
    ) then
      raise exception '선택한 시간에 % 예약이 이미 있어요. 다른 시간이나 룸을 선택해 주세요.', p_room using errcode='P0001';
    end if;
  end if;

  select coalesce(sum(r.children),0) into occupied from public.reservations r
  where r.visit_date=p_date and r.status <> 'cancelled'
    and r.visit_time <= p_time and p_time < coalesce(r.end_time, r.visit_time + interval '2 hours');
  if occupied >= 200 then raise exception '선택한 시간의 예약이 마감되었습니다. 다른 시간을 선택해 주세요.' using errcode='P0001'; end if;

  insert into public.reservations(request_id,visit_date,visit_time,end_time,visitor_name,phone,children,adults,reservation_type,party_room,consent_at)
  values(p_request_id,p_date,p_time,p_end,trim(p_name),regexp_replace(p_phone,'[^0-9]','','g'),p_children,p_adults,p_type,p_room,now())
  returning id into result;
  return result;
end; $$;

-- 관리자 상태 변경(확정·이용 완료·취소). 처리한 관리자를 기록합니다.
create or replace function public.set_reservation_status(p_id uuid,p_status text,p_actor uuid)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  update public.reservations set status=p_status,updated_by=p_actor where id=p_id;
  if not found then raise exception 'reservation not found' using errcode='P0002'; end if;
end; $$;

-- 관리자 예약 수정(신청·확정 상태만). 날짜·시간·예약자·연락처·인원·전체 대관을 고칩니다.
-- 자기 자신을 뺀 나머지 예약으로 정원·파티룸 겹침을 다시 확인합니다. 종류와 룸은 바꾸지 않습니다.
create or replace function public.update_reservation(
  p_id uuid, p_date date, p_time time, p_end time, p_name text, p_phone text,
  p_children integer, p_adults integer, p_full_rental boolean, p_actor uuid
) returns void language plpgsql set search_path='' as $$
declare
  current_row public.reservations%rowtype;
  occupied integer;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  select * into current_row from public.reservations where id=p_id for update;
  if not found then raise exception '예약을 찾지 못했어요. 새로고침해 주세요.' using errcode='P0001'; end if;
  if current_row.status not in ('pending','confirmed') then raise exception '이용 완료·취소된 예약은 수정할 수 없어요.' using errcode='P0001'; end if;
  if p_name is null or length(trim(p_name)) not between 1 and 20 then raise exception '예약자 이름(단체명)은 1~20자로 입력해 주세요.' using errcode='23514'; end if;
  if regexp_replace(coalesce(p_phone,''),'[^0-9]','','g') !~ '^01[016789][0-9]{7,8}$' then raise exception '올바른 휴대폰 번호를 입력해 주세요.' using errcode='23514'; end if;
  if p_children is null or p_children < 1 or p_children > 200 then raise exception '어린이 인원은 1~200명으로 입력해 주세요.' using errcode='23514'; end if;
  if p_adults is null or p_adults < 1 or p_adults > 99 then raise exception '보호자 인원은 1~99명으로 입력해 주세요.' using errcode='23514'; end if;
  if p_date is null or p_time is null or extract(minute from p_time) not in (0,30) or extract(second from p_time) <> 0 then raise exception '시간은 30분 단위로 골라 주세요.' using errcode='23514'; end if;

  perform pg_advisory_xact_lock(7494, p_date - date '2000-01-01');

  if current_row.reservation_type = 'party' then
    if p_end is null or extract(minute from p_end) not in (0,30) or p_time < time '10:00' or p_end > time '20:30' or p_end <= p_time then
      raise exception '룸 이용 시간은 10:00~20:30 사이에서 30분 단위로 골라 주세요.' using errcode='23514';
    end if;
    if p_end - p_time < interval '2 hours' then raise exception '룸은 최소 2시간부터 예약할 수 있어요.' using errcode='23514'; end if;
    if exists(
      select 1 from public.reservations r
      where r.id <> p_id and r.visit_date=p_date and r.status <> 'cancelled' and r.reservation_type='party' and r.party_room=current_row.party_room
        and r.visit_time < p_end and p_time < coalesce(r.end_time, r.visit_time + interval '2 hours')
    ) then
      raise exception '선택한 시간에 % 예약이 이미 있어요.', current_row.party_room using errcode='P0001';
    end if;
  else
    if p_time < time '10:00' or p_time > time '17:30' then raise exception '단체 예약은 10:00~17:30 사이에 시작해 주세요.' using errcode='23514'; end if;
    p_end := null;
  end if;

  select coalesce(sum(r.children),0) into occupied from public.reservations r
  where r.id <> p_id and r.visit_date=p_date and r.status <> 'cancelled'
    and r.visit_time <= p_time and p_time < coalesce(r.end_time, r.visit_time + interval '2 hours');
  if occupied >= 200 then raise exception '선택한 시간은 이미 정원(어린이 200명)이 찼어요.' using errcode='P0001'; end if;

  update public.reservations set
    visit_date=p_date, visit_time=p_time, end_time=p_end, visitor_name=trim(p_name),
    phone=regexp_replace(p_phone,'[^0-9]','','g'), children=p_children, adults=p_adults,
    full_rental=(current_row.reservation_type='group' and coalesce(p_full_rental,false)), updated_by=p_actor
  where id=p_id;
end; $$;

-- 단체 예약 전체 대관 표시(관리자가 확정할 때 체크). 룸 예약에는 쓸 수 없습니다.
create or replace function public.set_reservation_full_rental(p_id uuid,p_full boolean,p_actor uuid)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  update public.reservations set full_rental=coalesce(p_full,false),updated_by=p_actor where id=p_id and reservation_type='group';
  if not found then raise exception 'group reservation not found' using errcode='P0002'; end if;
end; $$;

-- ─────────────────────────────────────────────
-- 7. 소식 · 이벤트 · 팝업 (관리자에서 편집, 손님 화면에 노출)
--    관리자 화면은 세 목록을 한 번에 저장합니다. content_revision 으로 다른 창 수정 충돌을 막습니다.
-- ─────────────────────────────────────────────
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '' check (length(body) <= 5000),
  pinned boolean not null default false,
  enabled boolean not null default true,
  posted_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- 예전 구조(published_at) → 등록일(posted_on)
alter table public.notices add column if not exists posted_on date not null default ((now() at time zone 'Asia/Seoul')::date);
drop policy if exists public_notices on public.notices;
alter table public.notices drop column if exists published_at;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '' check (length(body) <= 5000),
  image_url text not null default '',
  enabled boolean not null default true,
  starts_on date, ends_on date,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
alter table public.events alter column image_url set default '';

create table if not exists public.popups (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '' check (length(body) <= 5000),
  image_url text not null default '',
  link_url text not null default '' check (link_url = '' or link_url = '/' or link_url ~ '^/[^/]'),
  enabled boolean not null default false,
  starts_on date, ends_on date,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
alter table public.popups alter column image_url set default '';

create table if not exists public.content_revision (
  id integer primary key default 1 check (id = 1),
  revision integer not null default 0 check (revision >= 0),
  updated_by uuid references public.admin_users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists notices_order_idx on public.notices(sort_order);
create index if not exists events_order_idx on public.events(sort_order);
create index if not exists popups_order_idx on public.popups(sort_order);

-- 세 목록 저장: 화면 순서대로 sort_order, 목록에서 지운 항목은 삭제. 새 revision 을 돌려줍니다.
create or replace function public.save_site_content(p_news jsonb, p_events jsonb, p_popups jsonb, p_expected_revision integer, p_actor uuid)
returns integer language plpgsql set search_path='' as $$
declare current_revision integer; next_revision integer; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  if jsonb_typeof(p_news) <> 'array' or jsonb_typeof(p_events) <> 'array' or jsonb_typeof(p_popups) <> 'array' then raise exception 'lists required' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(7493, 1);
  select revision into current_revision from public.content_revision where id=1 for update;
  if coalesce(current_revision,0) <> p_expected_revision then raise exception 'content revision conflict' using errcode='40001'; end if;

  delete from public.notices where id not in (select (x->>'id')::uuid from jsonb_array_elements(p_news) x);
  insert into public.notices(id,title,body,pinned,enabled,posted_on,sort_order)
  select (x->>'id')::uuid, trim(x->>'title'), coalesce(x->>'body',''), coalesce((x->>'pinned')::boolean,false), coalesce((x->>'enabled')::boolean,true),
         coalesce(nullif(x->>'date','')::date, today), (n-1)::integer
  from jsonb_array_elements(p_news) with ordinality as t(x,n)
  on conflict(id) do update set title=excluded.title, body=excluded.body, pinned=excluded.pinned, enabled=excluded.enabled, posted_on=excluded.posted_on, sort_order=excluded.sort_order;

  delete from public.events where id not in (select (x->>'id')::uuid from jsonb_array_elements(p_events) x);
  insert into public.events(id,title,body,image_url,enabled,starts_on,ends_on,sort_order)
  select (x->>'id')::uuid, trim(x->>'title'), coalesce(x->>'body',''), coalesce(x->>'image',''), coalesce((x->>'enabled')::boolean,true),
         nullif(x->>'start','')::date, nullif(x->>'end','')::date, (n-1)::integer
  from jsonb_array_elements(p_events) with ordinality as t(x,n)
  on conflict(id) do update set title=excluded.title, body=excluded.body, image_url=excluded.image_url, enabled=excluded.enabled, starts_on=excluded.starts_on, ends_on=excluded.ends_on, sort_order=excluded.sort_order;

  delete from public.popups where id not in (select (x->>'id')::uuid from jsonb_array_elements(p_popups) x);
  insert into public.popups(id,title,body,image_url,link_url,enabled,starts_on,ends_on,sort_order)
  select (x->>'id')::uuid, trim(x->>'title'), coalesce(x->>'body',''), coalesce(x->>'image',''), coalesce(x->>'link',''), coalesce((x->>'enabled')::boolean,false),
         nullif(x->>'start','')::date, nullif(x->>'end','')::date, (n-1)::integer
  from jsonb_array_elements(p_popups) with ordinality as t(x,n)
  on conflict(id) do update set title=excluded.title, body=excluded.body, image_url=excluded.image_url, link_url=excluded.link_url, enabled=excluded.enabled, starts_on=excluded.starts_on, ends_on=excluded.ends_on, sort_order=excluded.sort_order;

  insert into public.content_revision(id,revision,updated_by) values(1,1,p_actor)
  on conflict(id) do update set revision=public.content_revision.revision+1, updated_by=p_actor, updated_at=now()
  returning revision into next_revision;
  return next_revision;
end; $$;

-- ─────────────────────────────────────────────
-- 7-2. 전자 근로계약서
--   관리자가 직원별 서명 링크 발급(7일, 1회용, 이름·연락처 5회 실패 시 잠금)
--   → 직원 서명 → 계약서 원본(조건 JSON·해시)·이미지 보관(근로기준법상 3년, 삭제하지 않음)
-- ─────────────────────────────────────────────
create table if not exists public.contract_links (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  token_hash text not null unique check (length(token_hash) = 64),  -- 링크 원문이 아닌 SHA-256 해시만 저장
  terms_hash text not null check (length(terms_hash) = 64),          -- 발급 당시 근무 조건. 바뀌면 링크 무효
  expires_at timestamptz not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists contract_links_staff_idx on public.contract_links(staff_id, created_at desc);

create table if not exists public.staff_contracts (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete restrict,
  link_id uuid references public.contract_links(id) on delete set null,
  terms jsonb not null check (jsonb_typeof(terms) = 'object'),
  terms_hash text not null check (length(terms_hash) = 64),
  signer_name text not null check (length(trim(signer_name)) between 1 and 30),
  birth_date text not null check (birth_date ~ '^[0-9]{6}$'),
  bank text not null check (length(bank) between 1 and 20),
  account_number text not null check (account_number ~ '^[0-9-]{4,30}$'),
  account_holder text not null check (length(account_holder) between 1 and 30),
  address text not null check (length(address) between 1 and 200),
  image_path text not null,
  signature_path text not null,
  user_agent text not null default '' check (length(user_agent) <= 300),
  signed_at timestamptz not null default now()
);
create index if not exists staff_contracts_staff_idx on public.staff_contracts(staff_id, signed_at desc);

-- 서명 링크 발급: 그 직원의 기존 링크는 모두 무효로 하고 새 링크 하나만 남깁니다.
create or replace function public.issue_contract_link(p_staff_id uuid, p_token_hash text, p_terms_hash text, p_expires_at timestamptz, p_actor uuid)
returns uuid language plpgsql set search_path='' as $$
declare result uuid;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled and role='owner') then raise exception 'owner required' using errcode='42501'; end if;
  update public.contract_links set revoked_at=now() where staff_id=p_staff_id and used_at is null and revoked_at is null;
  insert into public.contract_links(staff_id, token_hash, terms_hash, expires_at, created_by)
  values(p_staff_id, p_token_hash, p_terms_hash, p_expires_at, p_actor) returning id into result;
  return result;
end; $$;

-- 서명 제출: 링크 사용 처리 + 계약서 보관 + 직원 정보 반영을 한 번에. 이미 쓴 링크면 아무것도 바뀌지 않습니다.
create or replace function public.sign_staff_contract(
  p_link_id uuid, p_terms jsonb, p_terms_hash text, p_signer_name text, p_birth_date text, p_bank text, p_account_number text,
  p_account_holder text, p_address text, p_image_path text, p_signature_path text, p_user_agent text
) returns uuid language plpgsql set search_path='' as $$
declare target uuid; result uuid;
begin
  update public.contract_links set used_at=now()
  where id=p_link_id and used_at is null and revoked_at is null and expires_at > now() and failed_attempts < 5 and terms_hash=p_terms_hash
  returning staff_id into target;
  if target is null then raise exception '계약서 재발급을 요청하세요.' using errcode='P0001'; end if;
  insert into public.staff_contracts(staff_id, link_id, terms, terms_hash, signer_name, birth_date, bank, account_number, account_holder, address, image_path, signature_path, user_agent)
  values(target, p_link_id, p_terms, p_terms_hash, trim(p_signer_name), p_birth_date, trim(p_bank), p_account_number, trim(p_account_holder), trim(p_address), p_image_path, p_signature_path, left(coalesce(p_user_agent,''),300))
  returning id into result;
  update public.staff set birth_date=p_birth_date, bank=trim(p_bank), account_number=p_account_number, account_holder=trim(p_account_holder),
    address=trim(p_address), contract_signed=true, contract_signed_at=now(), revision=revision+1, updated_by=null, updated_at=now()
  where id=target;
  return result;
end; $$;

-- 계약서 이미지·서명 보관용 비공개 버킷 (서버만 읽고 쓰며, 관리자에게는 몇 분짜리 임시 주소로 보여 줍니다)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('contracts','contracts',false,5242880,array['image/png'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- ─────────────────────────────────────────────
-- 7-3. 급여명세서 (실제 지급한 금액)
--   관리자 "급여" 탭에서 대표가 달마다 저장 → 직원 스케줄(/schedule) [급여명세서]에 표시.
--   저장한 금액이 그대로 명세서입니다(나중에 시급이 바뀌어도 지난 명세서는 그대로).
--   earnings/deductions: [{"label":"기본급","amount":123000,"detail":"84시간 × 10,700원"}, ...]
-- ─────────────────────────────────────────────
create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete restrict,
  pay_month text not null check (pay_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  pay_date date not null,
  staff_name text not null check (length(trim(staff_name)) between 1 and 30),
  basis text not null check (basis in ('hourly','monthly')),
  tax_type text not null check (tax_type in ('insurance','business','daily','none')),
  hourly_wage integer not null default 0 check (hourly_wage >= 0),
  monthly_salary integer not null default 0 check (monthly_salary >= 0),
  work_days integer not null default 0 check (work_days between 0 and 31),
  work_minutes integer not null default 0 check (work_minutes between 0 and 44640),
  earnings jsonb not null default '[]' check (jsonb_typeof(earnings) = 'array' and jsonb_array_length(earnings) <= 20),
  deductions jsonb not null default '[]' check (jsonb_typeof(deductions) = 'array' and jsonb_array_length(deductions) <= 20),
  gross bigint not null check (gross >= 0),
  total_deduction bigint not null check (total_deduction >= 0),
  net bigint not null,
  note text not null default '' check (length(note) <= 300),
  revision integer not null default 1,
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, pay_month)
);
create index if not exists payslips_month_idx on public.payslips(pay_month);

-- 명세서 저장(새로 만들기 = p_expected_revision 0). 합계는 항목에서 DB가 다시 계산합니다. 대표만.
create or replace function public.save_payslip(
  p_staff_id uuid, p_month text, p_pay_date date, p_basis text, p_tax_type text, p_hourly_wage integer, p_monthly_salary integer,
  p_work_days integer, p_work_minutes integer, p_earnings jsonb, p_deductions jsonb, p_note text, p_expected_revision integer, p_actor uuid
) returns uuid language plpgsql set search_path='' as $$
declare v_id uuid; v_revision integer; v_name text; v_gross bigint; v_deduction bigint;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled and role='owner') then raise exception 'owner required' using errcode='42501'; end if;
  select name into v_name from public.staff where id=p_staff_id;
  if v_name is null then raise exception 'staff not found' using errcode='P0002'; end if;
  if jsonb_typeof(p_earnings) <> 'array' or jsonb_typeof(p_deductions) <> 'array' or exists(
    select 1 from jsonb_array_elements(p_earnings || p_deductions) item
    where jsonb_typeof(item->'amount') <> 'number' or (item->>'amount')::numeric < 0 or (item->>'amount')::numeric <> trunc((item->>'amount')::numeric)
       or length(trim(coalesce(item->>'label',''))) not between 1 and 30 or length(coalesce(item->>'detail','')) > 80
  ) then raise exception 'invalid payslip items' using errcode='22023'; end if;
  select coalesce(sum((item->>'amount')::bigint),0) into v_gross from jsonb_array_elements(p_earnings) item;
  select coalesce(sum((item->>'amount')::bigint),0) into v_deduction from jsonb_array_elements(p_deductions) item;

  select id, revision into v_id, v_revision from public.payslips where staff_id=p_staff_id and pay_month=p_month for update;
  if v_id is null then
    if p_expected_revision <> 0 then raise exception 'payslip changed' using errcode='40001'; end if;
    insert into public.payslips(staff_id, pay_month, pay_date, staff_name, basis, tax_type, hourly_wage, monthly_salary, work_days, work_minutes, earnings, deductions, gross, total_deduction, net, note, updated_by)
    values(p_staff_id, p_month, p_pay_date, v_name, p_basis, p_tax_type, p_hourly_wage, p_monthly_salary, p_work_days, p_work_minutes, p_earnings, p_deductions, v_gross, v_deduction, v_gross - v_deduction, coalesce(p_note,''), p_actor)
    returning id into v_id;
  else
    if v_revision <> p_expected_revision then raise exception 'payslip changed' using errcode='40001'; end if;
    update public.payslips set pay_date=p_pay_date, staff_name=v_name, basis=p_basis, tax_type=p_tax_type, hourly_wage=p_hourly_wage, monthly_salary=p_monthly_salary,
      work_days=p_work_days, work_minutes=p_work_minutes, earnings=p_earnings, deductions=p_deductions, gross=v_gross, total_deduction=v_deduction,
      net=v_gross - v_deduction, note=coalesce(p_note,''), revision=revision+1, updated_by=p_actor, updated_at=now()
    where id=v_id;
  end if;
  return v_id;
end; $$;

-- 지급 취소(명세서 삭제). 대표만. 변경 기록에는 남습니다.
create or replace function public.delete_payslip(p_id uuid, p_expected_revision integer, p_actor uuid)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled and role='owner') then raise exception 'owner required' using errcode='42501'; end if;
  -- 삭제 기록에 누가 지웠는지 남도록 먼저 작성자를 바꿉니다.
  update public.payslips set updated_by=p_actor where id=p_id and revision=p_expected_revision;
  if not found then raise exception 'payslip changed' using errcode='40001'; end if;
  delete from public.payslips where id=p_id;
end; $$;

-- ─────────────────────────────────────────────
-- 8. 이벤트·팝업 이미지 저장소 (공개 읽기, 업로드는 로그인한 관리자 → 서버만)
-- ─────────────────────────────────────────────
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('site-media','site-media',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- ─────────────────────────────────────────────
-- 9. 변경 기록 (매출·근태·예약·직원·소식/이벤트/팝업) — 관리자 "변경 기록" 메뉴에서 봅니다.
--    비밀번호·연락처·예약자 이름·계좌번호·생년월일은 기록하지 않습니다.
-- ─────────────────────────────────────────────
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key, table_name text not null, record_id text not null,
  operation text not null, actor_id uuid, before_data jsonb, after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_record_idx on public.audit_logs(table_name,record_id,created_at desc);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
create or replace function public.write_audit_log() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb; row_value jsonb;
begin
  if tg_op <> 'INSERT' then before_row := to_jsonb(old)-'password_hash'-'phone'-'visitor_name'-'account_number'-'birth_date'-'address'; end if;
  if tg_op <> 'DELETE' then after_row := to_jsonb(new)-'password_hash'-'phone'-'visitor_name'-'account_number'-'birth_date'-'address'; end if;
  -- 저장 버전·작성자만 바뀐 수정은 기록하지 않습니다.
  if tg_op='UPDATE' and (before_row-'revision'-'updated_at'-'updated_by') = (after_row-'revision'-'updated_at'-'updated_by') then return new; end if;
  row_value:=coalesce(after_row,before_row);
  insert into public.audit_logs(table_name,record_id,operation,actor_id,before_data,after_data)
  values(tg_table_name,coalesce(row_value->>'id',row_value->>'sale_date',row_value->>'work_date'),tg_op,nullif(row_value->>'updated_by','')::uuid,before_row,after_row);
  if tg_op='DELETE' then return old; end if; return new;
end; $$;

-- ─────────────────────────────────────────────
-- 10. 예전 버전에서 만들었지만 지금 화면에서 쓰지 않는 것 정리
--     (놀이공간·히어로는 코드 고정, 타임슬롯·파티룸 표 대신 위 예약 규칙, 알림톡 미사용)
-- ─────────────────────────────────────────────
drop trigger if exists reservation_notification on public.reservations;
drop function if exists public.enqueue_reservation_notification();
drop table if exists public.notification_outbox;
drop function if exists public.create_reservation(uuid,date,time,text,text,integer,integer,text,boolean);
drop function if exists public.get_reservation_calendar(date,date);
drop function if exists public.save_site_content(jsonb,integer,uuid);
drop table if exists public.space_images, public.spaces, public.hero_settings, public.site_settings, public.party_rooms, public.booking_slots, public.site_content cascade;

-- ─────────────────────────────────────────────
-- 11. 트리거 연결 · 권한(RLS) — 손님/외부는 직접 접근 불가, 서버(service_role)만
-- ─────────────────────────────────────────────
do $$ declare name text; begin
  foreach name in array array['admin_users','daily_sales','reservations','notices','events','popups'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I',name);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',name);
  end loop;
  foreach name in array array['reservations','daily_sales','notices','events','popups','attendance_days','staff','payslips'] loop
    execute format('drop trigger if exists audit_change on public.%I',name);
    execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function public.write_audit_log()',name);
  end loop;
  foreach name in array array['admin_users','daily_sales','staff','attendance_days','reservations','notices','events','popups','content_revision','audit_logs','contract_links','staff_contracts','payslips'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on table public.%I from anon, authenticated',name);
    execute format('grant select,insert,update,delete on table public.%I to service_role',name);
  end loop;
end $$;
-- 예전에 만든 공개 읽기 정책 제거(이제 손님 화면도 서버를 거쳐 읽습니다)
drop policy if exists public_events on public.events;
drop policy if exists public_popups on public.popups;
grant usage,select on sequence public.audit_logs_id_seq to service_role;

revoke all on function public.touch_updated_at(), public.rotate_admin_session(), public.guard_reservation_status(), public.write_audit_log() from public, anon, authenticated;
revoke all on function public.authenticate_admin(text,text) from public, anon, authenticated;
revoke all on function public.save_daily_sale(date,bigint,bigint,bigint,bigint,bigint,text,integer,uuid) from public, anon, authenticated;
revoke all on function public.sales_summary(text,date,date) from public, anon, authenticated;
revoke all on function public.book_reservation(uuid,date,time,time,text,text,integer,integer,text,text,boolean) from public, anon, authenticated;
revoke all on function public.set_reservation_status(uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.set_reservation_full_rental(uuid,boolean,uuid) from public, anon, authenticated;
revoke all on function public.update_reservation(uuid,date,time,time,text,text,integer,integer,boolean,uuid) from public, anon, authenticated;
revoke all on function public.save_site_content(jsonb,jsonb,jsonb,integer,uuid) from public, anon, authenticated;
revoke all on function public.issue_contract_link(uuid,text,text,timestamptz,uuid) from public, anon, authenticated;
revoke all on function public.sign_staff_contract(uuid,jsonb,text,text,text,text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.save_payslip(uuid,text,date,text,text,integer,integer,integer,integer,jsonb,jsonb,text,integer,uuid), public.delete_payslip(uuid,integer,uuid) from public, anon, authenticated;
grant execute on function
  public.authenticate_admin(text,text),
  public.save_daily_sale(date,bigint,bigint,bigint,bigint,bigint,text,integer,uuid),
  public.sales_summary(text,date,date),
  public.book_reservation(uuid,date,time,time,text,text,integer,integer,text,text,boolean),
  public.set_reservation_status(uuid,text,uuid),
  public.set_reservation_full_rental(uuid,boolean,uuid),
  public.update_reservation(uuid,date,time,time,text,text,integer,integer,boolean,uuid),
  public.save_site_content(jsonb,jsonb,jsonb,integer,uuid),
  public.issue_contract_link(uuid,text,text,timestamptz,uuid),
  public.sign_staff_contract(uuid,jsonb,text,text,text,text,text,text,text,text,text,text),
  public.save_payslip(uuid,text,date,text,text,integer,integer,integer,integer,jsonb,jsonb,text,integer,uuid),
  public.delete_payslip(uuid,integer,uuid)
to service_role;

commit;
