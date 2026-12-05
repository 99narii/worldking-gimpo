-- 월드킹 Supabase 한 번에 설정: 01-schema + 06-attendance + 07-staff 를 순서대로 합친 파일입니다.
-- SQL Editor에 전체를 붙여넣고 Run 하세요. 다시 실행해도 기존 데이터는 지워지지 않습니다.
-- (04·05 변경 사항은 01에 이미 들어 있습니다.) 원본을 고치면 이 파일도 다시 만들어야 합니다.

-- ===================== 01-schema.sql =====================
-- WORLDKING: Supabase SQL Editor에서 이 파일 전체를 먼저 실행합니다.
-- 비밀번호/서비스 키는 프런트엔드에 두지 않습니다.
-- 관리자 인증은 Next.js 서버 쿠키 + 서비스 역할 API 방식입니다(Supabase Auth 방식 아님).
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-zA-Z0-9_.-]{3,40}$'),
  password_hash text not null,
  display_name text not null default '관리자',
  enabled boolean not null default true,
  session_version uuid not null default gen_random_uuid(),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  brand_name text not null default 'WORLDKING', branch_name text not null default '김포점',
  announcement text not null default '행복한 놀이터, 월드킹',
  address text not null default '', phone text not null default '',
  opening_hours jsonb not null default '{}'::jsonb,
  prices jsonb not null default '[]'::jsonb,
  directions text not null default '', naver_map_url text not null default '', instagram_url text not null default '',
  updated_at timestamptz not null default now()
);
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique, title text not null check (length(trim(title)) between 1 and 40),
  english_title text not null default '', description text not null default '',
  sort_order integer not null default 0 check (sort_order >= 0), enabled boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.space_images (
  id uuid primary key default gen_random_uuid(), space_id uuid not null references public.spaces(id) on delete cascade,
  image_url text not null, storage_path text, title text not null default '', description text not null default '',
  object_position text not null default '50% 50%', sort_order integer not null default 0 check (sort_order >= 0),
  enabled boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.hero_settings (
  id integer primary key default 1 check (id = 1),
  title text not null, description text not null default '', media_type text not null default 'image' check (media_type in ('image','video')),
  image_url text not null, video_url text, button_label text not null default '우리 아이 놀러가기',
  button_url text not null default '/reservation' check (button_url ~ '^/[^/]'),
  enabled boolean not null default true, updated_at timestamptz not null default now(),
  check (media_type <> 'video' or nullif(trim(video_url),'') is not null)
);
create table if not exists public.popups (
  id uuid primary key default gen_random_uuid(), title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '', image_url text not null, link_url text not null default '',
  enabled boolean not null default false, starts_on date, ends_on date,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on),
  check (link_url = '' or link_url = '/' or link_url ~ '^/[^/]')
);
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(), title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '', pinned boolean not null default false, enabled boolean not null default true,
  sort_order integer not null default 0 check (sort_order >= 0), published_at timestamptz not null default now(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(), title text not null check (length(trim(title)) between 1 and 100),
  body text not null default '', image_url text not null, enabled boolean not null default true,
  starts_on date, ends_on date, sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
create table if not exists public.booking_slots (
  start_time time primary key, enabled boolean not null default true,
  capacity integer check (capacity is null or capacity > 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.party_rooms (
  id uuid primary key default gen_random_uuid(), name text not null, capacity integer not null check (capacity > 0),
  enabled boolean not null default true, sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(), request_id uuid not null unique default gen_random_uuid(),
  visit_date date not null, visit_time time not null references public.booking_slots(start_time),
  visitor_name text not null check (length(trim(visitor_name)) between 1 and 30),
  phone text not null check (phone ~ '^01[016789][0-9]{7,8}$'),
  children integer not null check (children between 1 and 200), adults integer not null check (adults between 1 and 50),
  reservation_type text not null check (reservation_type in ('visit','group','party')),
  party_room_id uuid references public.party_rooms(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','confirmed','completed','cancelled')),
  consent_at timestamptz not null, consent_version text not null default 'v1',
  confirmed_at timestamptz, completed_at timestamptz, cancelled_at timestamptz,
  updated_by uuid references public.admin_users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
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
create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references public.reservations(id) on delete cascade,
  event_type text not null check (event_type in ('received','confirmed','cancelled')),
  audience text not null check (audience in ('customer','staff')),
  state text not null default 'pending' check (state in ('pending','processing','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0), provider_message_id text, last_error text,
  available_at timestamptz not null default now(), sent_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(reservation_id,event_type,audience)
);
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key, table_name text not null, record_id text not null,
  operation text not null, actor_id uuid, before_data jsonb, after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists spaces_order_idx on public.spaces(sort_order,created_at);
create index if not exists space_images_order_idx on public.space_images(space_id,sort_order,created_at);
create index if not exists notices_public_idx on public.notices(pinned desc,sort_order,published_at desc) where enabled;
create index if not exists reservations_date_idx on public.reservations(visit_date,visit_time,status);
create index if not exists reservation_pending_idx on public.reservations(created_at) where status='pending';
create index if not exists events_order_idx on public.events(sort_order,starts_on,ends_on) where enabled;
create index if not exists popups_order_idx on public.popups(sort_order,starts_on,ends_on) where enabled;
create index if not exists outbox_pending_idx on public.notification_outbox(available_at) where state in ('pending','failed');
create index if not exists audit_logs_record_idx on public.audit_logs(table_name,record_id,created_at desc);

-- updated_at 및 관리자 비밀번호 변경 시 세션 무효화
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at := now(); return new; end; $$;
create or replace function public.rotate_admin_session() returns trigger language plpgsql set search_path='' as $$
begin
  if new.password_hash is distinct from old.password_hash or new.enabled is distinct from old.enabled or new.username is distinct from old.username then
    new.session_version := gen_random_uuid(); new.failed_attempts := 0; new.locked_until := null;
  end if;
  return new;
end; $$;
drop trigger if exists admin_session_rotation on public.admin_users;
create trigger admin_session_rotation before update on public.admin_users for each row execute function public.rotate_admin_session();
do $$ declare name text; begin
  foreach name in array array['admin_users','site_settings','spaces','space_images','hero_settings','popups','notices','events','booking_slots','party_rooms','reservations','daily_sales','notification_outbox'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I',name);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',name);
  end loop;
end $$;

-- 서버만 호출할 수 있는 간단한 아이디/비밀번호 인증. 5회 실패 시 15분 잠금.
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

-- 상태 전이 검사: 승인 전 이용 완료 불가. 완료 상태는 공개 달력에 따로 노출하지 않음.
create or replace function public.guard_reservation_status() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.status <> 'pending' then raise exception 'new reservations must be pending' using errcode='23514'; end if;
  elsif new.status is distinct from old.status then
    if not ((old.status='pending' and new.status in ('confirmed','cancelled')) or (old.status='confirmed' and new.status in ('completed','cancelled'))) then
      raise exception 'invalid reservation transition' using errcode='23514';
    end if;
    if new.status='confirmed' then
      if (select capacity from public.booking_slots where start_time=new.visit_time) is not null and
         (select coalesce(sum(r.children+r.adults),0) from public.reservations r where r.visit_date=new.visit_date and r.visit_time=new.visit_time and r.status in ('confirmed','completed') and r.id<>new.id) + new.children + new.adults > (select capacity from public.booking_slots where start_time=new.visit_time) then
        raise exception 'slot capacity exceeded' using errcode='23514';
      end if;
      new.confirmed_at:=now();
    elsif new.status='completed' then new.completed_at:=now();
    elsif new.status='cancelled' then new.cancelled_at:=now(); end if;
  end if;
  return new;
end; $$;
drop trigger if exists reservation_status_guard on public.reservations;
create trigger reservation_status_guard before insert or update on public.reservations for each row execute function public.guard_reservation_status();

create or replace function public.enqueue_reservation_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare event_name text;
begin
  if tg_op='INSERT' then event_name:='received';
  elsif new.status is distinct from old.status and new.status in ('confirmed','cancelled') then event_name:=new.status;
  else return new; end if;
  insert into public.notification_outbox(reservation_id,event_type,audience) values(new.id,event_name,'customer'),(new.id,event_name,'staff') on conflict do nothing;
  return new;
end; $$;
drop trigger if exists reservation_notification on public.reservations;
create trigger reservation_notification after insert or update on public.reservations for each row execute function public.enqueue_reservation_notification();

-- 감사 기록에서 비밀번호와 연락처는 제외. 매출 수정 이력도 함께 보관.
create or replace function public.write_audit_log() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb; row_value jsonb;
begin
  if tg_op <> 'INSERT' then before_row := to_jsonb(old)-'password_hash'-'phone'-'visitor_name'; end if;
  if tg_op <> 'DELETE' then after_row := to_jsonb(new)-'password_hash'-'phone'-'visitor_name'; end if;
  row_value:=coalesce(after_row,before_row);
  insert into public.audit_logs(table_name,record_id,operation,actor_id,before_data,after_data)
  values(tg_table_name,coalesce(row_value->>'id',row_value->>'sale_date'),tg_op,nullif(row_value->>'updated_by','')::uuid,before_row,after_row);
  if tg_op='DELETE' then return old; end if; return new;
end; $$;
do $$ declare name text; begin
  foreach name in array array['spaces','space_images','hero_settings','popups','notices','events','reservations','daily_sales'] loop
    execute format('drop trigger if exists audit_change on public.%I',name);
    execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function public.write_audit_log()',name);
  end loop;
end $$;

-- 매출: 날짜별 한 행 + 낙관적 잠금. 다른 창의 최신 변경을 덮어쓰지 않습니다.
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

-- 일/주/월/요일/연도 집계. 주=월요일 시작, 금액=원, 평균=입력일(0원 포함) 기준.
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

-- 이름은 마스킹하여 공개하며, 전화번호/상태 변경 이력은 반환하지 않습니다.
create or replace function public.get_reservation_calendar(p_from date,p_to date)
returns table(id uuid,visit_date date,visit_time time,display_name text,children integer,adults integer,reservation_type text)
language plpgsql stable security definer set search_path='' as $$
begin
  if p_from is null or p_to is null or p_to<p_from or p_to-p_from>62 then raise exception 'maximum 63-day calendar range' using errcode='22023'; end if;
  return query select r.id,r.visit_date,r.visit_time,left(trim(r.visitor_name),greatest(length(trim(r.visitor_name))-1,0))||'*',r.children,r.adults,r.reservation_type
  from public.reservations r where r.visit_date between p_from and p_to and r.status in ('confirmed','completed') order by r.visit_date,r.visit_time,r.created_at;
end; $$;

-- 서버에서만 예약 접수. request_id로 네트워크 재시도 시 중복 접수를 방지합니다.
create or replace function public.create_reservation(p_request_id uuid,p_date date,p_time time,p_name text,p_phone text,p_children integer,p_adults integer,p_type text,p_consent boolean)
returns uuid language plpgsql set search_path='' as $$
declare result uuid; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not coalesce(p_consent,false) then raise exception 'consent required' using errcode='23514'; end if;
  if p_date < today or p_date>today+180 then raise exception 'invalid booking date' using errcode='23514'; end if;
  if not exists(select 1 from public.booking_slots where start_time=p_time and enabled) then raise exception 'slot not available' using errcode='23514'; end if;
  insert into public.reservations(request_id,visit_date,visit_time,visitor_name,phone,children,adults,reservation_type,consent_at)
  values(p_request_id,p_date,p_time,trim(p_name),regexp_replace(p_phone,'[^0-9]','','g'),p_children,p_adults,p_type,now())
  on conflict(request_id) do nothing returning id into result;
  if result is null then select id into result from public.reservations where request_id=p_request_id; end if;
  return result;
end; $$;

create or replace function public.set_reservation_status(p_id uuid,p_status text,p_actor uuid)
returns void language plpgsql set search_path='' as $$
declare reservation public.reservations%rowtype;
begin
  if not exists(select 1 from public.admin_users where id=p_actor and enabled) then raise exception 'admin required' using errcode='42501'; end if;
  select * into reservation from public.reservations where id=p_id;
  if not found then raise exception 'reservation not found' using errcode='P0002'; end if;
  -- 같은 타임슬롯의 승인 작업을 직렬화해 정원 초과를 방지합니다.
  perform pg_advisory_xact_lock(hashtextextended(reservation.visit_date::text||'/'||reservation.visit_time::text,0));
  update public.reservations set status=p_status,updated_by=p_actor where id=p_id;
end; $$;

-- 모든 테이블 RLS 적용. 공개 콘텐츠만 읽기 허용, 쓰기·비공개 데이터는 서버 전용.
do $$ declare name text; begin
  foreach name in array array['admin_users','site_settings','spaces','space_images','hero_settings','popups','notices','events','booking_slots','party_rooms','reservations','daily_sales','notification_outbox','audit_logs'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on table public.%I from anon, authenticated',name);
    execute format('grant select,insert,update,delete on table public.%I to service_role',name);
  end loop;
end $$;
grant usage,select on sequence public.audit_logs_id_seq to service_role;
grant select on public.site_settings,public.spaces,public.space_images,public.hero_settings,public.popups,public.notices,public.events,public.booking_slots,public.party_rooms to anon,authenticated;
drop policy if exists public_site_settings on public.site_settings;
create policy public_site_settings on public.site_settings for select to anon,authenticated using(true);
drop policy if exists public_spaces on public.spaces;
create policy public_spaces on public.spaces for select to anon,authenticated using(enabled);
drop policy if exists public_space_images on public.space_images;
create policy public_space_images on public.space_images for select to anon,authenticated using(enabled and exists(select 1 from public.spaces s where s.id=space_id and s.enabled));
drop policy if exists public_hero on public.hero_settings;
create policy public_hero on public.hero_settings for select to anon,authenticated using(enabled);
drop policy if exists public_notices on public.notices;
create policy public_notices on public.notices for select to anon,authenticated using(enabled and published_at<=now());
drop policy if exists public_events on public.events;
create policy public_events on public.events for select to anon,authenticated using(enabled and (starts_on is null or starts_on<=(now() at time zone 'Asia/Seoul')::date) and (ends_on is null or ends_on>=(now() at time zone 'Asia/Seoul')::date));
drop policy if exists public_popups on public.popups;
create policy public_popups on public.popups for select to anon,authenticated using(enabled and (starts_on is null or starts_on<=(now() at time zone 'Asia/Seoul')::date) and (ends_on is null or ends_on>=(now() at time zone 'Asia/Seoul')::date));
drop policy if exists public_booking_slots on public.booking_slots;
create policy public_booking_slots on public.booking_slots for select to anon,authenticated using(enabled);
drop policy if exists public_party_rooms on public.party_rooms;
create policy public_party_rooms on public.party_rooms for select to anon,authenticated using(enabled);

revoke all on function public.authenticate_admin(text,text) from public,anon,authenticated;
revoke all on function public.save_daily_sale(date,bigint,bigint,bigint,bigint,bigint,text,integer,uuid) from public,anon,authenticated;
revoke all on function public.sales_summary(text,date,date) from public,anon,authenticated;
revoke all on function public.create_reservation(uuid,date,time,text,text,integer,integer,text,boolean) from public,anon,authenticated;
revoke all on function public.set_reservation_status(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.touch_updated_at(),public.rotate_admin_session(),public.guard_reservation_status(),public.enqueue_reservation_notification(),public.write_audit_log() from public,anon,authenticated;
revoke all on function public.get_reservation_calendar(date,date) from public,anon,authenticated;
grant execute on function public.authenticate_admin(text,text),public.save_daily_sale(date,bigint,bigint,bigint,bigint,bigint,text,integer,uuid),public.sales_summary(text,date,date),public.create_reservation(uuid,date,time,text,text,integer,integer,text,boolean),public.set_reservation_status(uuid,text,uuid) to service_role;
grant execute on function public.get_reservation_calendar(date,date) to anon,authenticated,service_role;

-- 공개 이미지/영상 전용 버킷. 고객 개인정보는 업로드하지 않습니다.
-- 파일 업로드/수정/삭제는 로그인 검증을 마친 Next.js 서버의 service_role만 수행합니다.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('site-media','site-media',true,20971520,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

insert into public.site_settings(id) values(1) on conflict do nothing;
insert into public.hero_settings(id,title,description,image_url)
values(1,E'아이의 세상이\n더 커지는 곳.',E'행복한 하루,\n월드킹 김포점에서 만나요.','/hero-playground.svg') on conflict do nothing;
insert into public.spaces(slug,title,english_title,description,sort_order) values
('play','놀거리','LET’S PLAY','아이의 상상력이 자라는 시간',0),
('cafe','쉴거리','TAKE A LITTLE BREAK','부모님에게도 편안한 쉼을',1),
('party','함께 즐길거리','BETTER TOGETHER','함께여서 더 특별한 하루',2) on conflict(slug) do nothing;
insert into public.booking_slots(start_time) select make_time(hour,minute,0) from generate_series(10,17) as hour, unnest(array[0,30]) as minute on conflict do nothing;
commit;

-- ===================== 06-attendance.sql =====================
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

-- ===================== 07-staff.sql =====================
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
