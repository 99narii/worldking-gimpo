-- 자주 쓰는 조회 (schema.sql 실행 후). 조회문은 그대로 실행하면 됩니다.
-- 데이터 수정은 관리자 화면에서 하는 것을 권장합니다(수정 충돌·규칙 검사가 화면/함수에 들어 있습니다).

-- ── 예약 ──
-- 오늘 예약 (취소 제외)
select visit_time, end_time, reservation_type, party_room, visitor_name, phone, children, adults, status
from public.reservations
where visit_date = (now() at time zone 'Asia/Seoul')::date and status <> 'cancelled'
order by visit_time;

-- 확인이 필요한 예약 신청(대기) 목록
select visit_date, visit_time, reservation_type, party_room, visitor_name, phone, children, adults, created_at
from public.reservations where status = 'pending' order by visit_date, visit_time;

-- 날짜별 룸 사용 현황
select visit_date, party_room, visit_time, end_time, status
from public.reservations where reservation_type = 'party' and status <> 'cancelled' and visit_date >= (now() at time zone 'Asia/Seoul')::date
order by visit_date, party_room, visit_time;

-- 월별 예약 건수·인원 (취소 제외)
select to_char(visit_date, 'YYYY-MM') as month, reservation_type, count(*) as teams, sum(children) as children, sum(adults) as adults
from public.reservations where status <> 'cancelled' group by 1, 2 order by 1, 2;

-- ── 매출 ──
select * from public.sales_summary('month', date '2026-01-01', date '2026-12-31');   -- 월별
select * from public.sales_summary('weekday', date '2026-01-01', date '2026-12-31'); -- 요일별 평균
select sale_date, card, cash, transfer, other, refund, net_amount, note from public.daily_sales order by sale_date desc limit 31;

-- ── 직원 · 근태 ──
select name, role, phone, birth_date, work_days, start_time, end_time, hourly_wage, monthly_salary, tax_type, hire_date, leave_date, active
from public.staff order by active desc, name;

-- 이번 달 근태 (하루 1행, 근무자 목록 JSON)
select work_date, entry->>'name' as name, entry->>'status' as status, entry->>'start' as start, entry->>'end' as "end", entry->>'note' as note
from public.attendance_days, jsonb_array_elements(entries) as entry
where work_date >= date_trunc('month', now() at time zone 'Asia/Seoul')::date
order by work_date, name;

-- ── 소식 · 이벤트 · 팝업 ──
select title, pinned, enabled, posted_on from public.notices order by sort_order;
select title, enabled, starts_on, ends_on, image_url from public.events order by sort_order;
select title, enabled, starts_on, ends_on, link_url, image_url from public.popups order by sort_order;

-- ── 변경 기록 (누가 언제 무엇을 바꿨는지) ──
select l.created_at, l.table_name, l.operation, a.display_name, l.before_data, l.after_data
from public.audit_logs l left join public.admin_users a on a.id = l.actor_id
order by l.created_at desc limit 50;
