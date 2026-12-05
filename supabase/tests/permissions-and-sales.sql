-- 임시 DB 검증용. 실제 프로젝트에서는 별도 테스트 환경에서만 실행하세요.
-- 모든 테스트 데이터는 마지막 rollback으로 제거됩니다.
begin;
insert into public.admin_users(id,username,password_hash) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','sql_test_admin',extensions.crypt('OnlyForSqlTest_12345',extensions.gen_salt('bf',10)));
do $$
begin
  if (select count(*) from public.authenticate_admin('sql_test_admin','OnlyForSqlTest_12345')) <> 1 then raise exception 'correct password failed'; end if;
  if (select count(*) from public.authenticate_admin('sql_test_admin','wrong')) <> 0 then raise exception 'wrong password accepted'; end if;
  perform public.authenticate_admin('sql_test_admin','wrong');
  perform public.authenticate_admin('sql_test_admin','wrong');
  perform public.authenticate_admin('sql_test_admin','wrong');
  perform public.authenticate_admin('sql_test_admin','wrong');
  if (select locked_until is null from public.admin_users where username='sql_test_admin') then raise exception 'account not locked'; end if;
  if (select count(*) from public.authenticate_admin('sql_test_admin','OnlyForSqlTest_12345')) <> 0 then raise exception 'locked account accepted'; end if;
end $$;
update public.admin_users set locked_until=null,failed_attempts=0 where username='sql_test_admin';
set local role service_role;
select public.save_daily_sale('2024-12-30',100,0,0,0,0,'test',0,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.save_daily_sale('2025-01-01',200,0,0,0,30,'test',0,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.save_daily_sale('2025-01-06',0,0,0,0,0,'zero day',0,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select public.save_daily_sale('2025-01-13',50,0,0,0,100,'refund day',0,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
do $$
begin
  if (select net from public.sales_summary('week','2024-12-01','2025-12-31') where period_key='2024-12-30')<>270 then raise exception 'ISO week aggregate failed'; end if;
  if (select net from public.sales_summary('month','2025-01-01','2025-12-31'))<>120 then raise exception 'month aggregate failed'; end if;
  if (select average_net from public.sales_summary('weekday','2024-12-01','2025-12-31') where period_key='1')<>17 then raise exception 'weekday zero inclusion failed'; end if;
  if (select count(*) from public.sales_summary('year','2024-01-01','2025-12-31'))<>2 then raise exception 'year aggregate failed'; end if;
  begin perform public.save_daily_sale('2025-01-01',999,0,0,0,0,'stale',0,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'stale overwrite accepted'; exception when serialization_failure then null; end;
  perform public.save_daily_sale('2025-01-01',300,0,0,0,30,'updated',1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  if (select revision from public.daily_sales where sale_date='2025-01-01')<>2 then raise exception 'revision failed'; end if;
  if (select count(*) from public.audit_logs where table_name='daily_sales')<5 then raise exception 'audit failed'; end if;
end $$;
select public.create_reservation('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',(now() at time zone 'Asia/Seoul')::date,'10:00','테스트고객','01000000000',2,2,'visit',true);
select public.create_reservation('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',(now() at time zone 'Asia/Seoul')::date,'10:00','테스트고객','01000000000',2,2,'visit',true);
do $$ declare booking_id uuid; today date := (now() at time zone 'Asia/Seoul')::date; begin
  select id into booking_id from public.reservations where request_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if (select count(*) from public.reservations where request_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')<>1 then raise exception 'idempotency failed'; end if;
  if (select count(*) from public.get_reservation_calendar(today,today))<>0 then raise exception 'pending booking exposed'; end if;
  begin perform public.set_reservation_status(booking_id,'completed','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'); raise exception 'pending completion accepted'; exception when check_violation then null; end;
  perform public.set_reservation_status(booking_id,'confirmed','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  perform public.set_reservation_status(booking_id,'completed','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  if (select count(*) from public.get_reservation_calendar(today,today))<>1 then raise exception 'public approved calendar failed'; end if;
  if (select display_name from public.get_reservation_calendar(today,today))='테스트고객' then raise exception 'masking failed'; end if;
  if (select count(*) from public.notification_outbox where reservation_id=booking_id)<>4 then raise exception 'notification queue failed'; end if;
end $$;
reset role;
insert into public.events(title,image_url,enabled) values('private test','/test.png',false);
set local role anon;
do $$ begin
  begin perform * from public.admin_users; raise exception 'anonymous admin access allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.daily_sales; raise exception 'anonymous sales access allowed'; exception when insufficient_privilege then null; end;
  begin perform * from public.reservations; raise exception 'anonymous reservation access allowed'; exception when insufficient_privilege then null; end;
  begin perform public.authenticate_admin('sql_test_admin','OnlyForSqlTest_12345'); raise exception 'anonymous auth RPC allowed'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.events where title='private test') then raise exception 'private content leaked'; end if;
  perform * from public.get_reservation_calendar((now() at time zone 'Asia/Seoul')::date,(now() at time zone 'Asia/Seoul')::date);
end $$;
reset role;
rollback;
select 'PASS: auth, lockout, revenue summaries, optimistic locking, booking workflow, outbox, anonymous RLS' as result;
