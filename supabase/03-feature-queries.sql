-- 조회 쿼리는 그대로 실행 가능합니다. 쓰기 예시는 주석을 해제하고 값을 바꿔 개별 실행하세요.
-- SQL Editor는 관리자 권한으로 실행됩니다. 일반 웹 사용자는 동일 권한을 갖지 않습니다.

-- 1. 사이트 기본 정보 / 헤더 배너 / 이용 요금 / 연락처 / SNS
select * from public.site_settings where id=1;
-- update public.site_settings set announcement='새 안내 문구', phone='실제 전화번호', address='실제 주소',
--   opening_hours='{"weekday":"10:00~18:00","weekend":"10:00~19:00"}'::jsonb,
--   prices='[{"label":"어린이","amount":0}]'::jsonb where id=1;

-- 2. 공간명 및 갤러리 이미지
select s.id,s.slug,s.title,s.english_title,s.description,s.enabled,s.sort_order,
  coalesce(jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'image_url',i.image_url,'sort_order',i.sort_order)
    order by i.sort_order,i.created_at) filter(where i.id is not null),'[]'::jsonb) as images
from public.spaces s left join public.space_images i on i.space_id=s.id
 group by s.id order by s.sort_order,s.created_at;
-- insert into public.spaces(slug,title,english_title,description,sort_order) values('food','먹거리','FOOD','맛있는 휴식',3) returning id;
-- 사진은 Storage API로 site-media 버킷에 업로드한 뒤 URL과 경로를 저장합니다.
-- insert into public.space_images(space_id,image_url,storage_path,title,sort_order)
-- values('공간 UUID','https://PROJECT.supabase.co/storage/v1/object/public/site-media/파일명.jpg','파일명.jpg','공간 사진',0);
-- 재정렬은 한 트랜잭션에서 처리합니다.
-- begin;
-- update public.spaces set sort_order=0 where id='첫 번째 UUID';
-- update public.spaces set sort_order=1 where id='두 번째 UUID';
-- commit;
-- update public.space_images set sort_order=0 where id='사진 UUID';
-- delete from public.space_images where id='사진 UUID'; -- Storage 파일 삭제는 별도로 API 호출

-- 3. 메인 히어로 이미지/영상과 문구
select * from public.hero_settings where id=1;
-- update public.hero_settings set media_type='video',video_url='공개 영상 URL',image_url='커버 이미지 URL',
-- title=E'첫 번째 줄\n두 번째 줄',description='소개',button_label='예약하기' where id=1;

-- 4. 팝업과 이벤트: 노출 기간은 한국 날짜 기준, 시작/종료일 포함
select * from public.popups order by sort_order,created_at;
select * from public.events order by sort_order,created_at;
-- insert into public.popups(title,body,image_url,link_url,enabled,starts_on,ends_on)
-- values('새 소식','팝업 내용','이미지 URL','/reservation',true,'2026-10-01','2026-10-31');
-- insert into public.events(title,body,image_url,enabled,starts_on,ends_on,sort_order)
-- values('이벤트 제목','상세 내용','정사각형 이미지 URL',true,'2026-10-01','2026-10-31',0);
-- update public.popups set enabled=false where id='팝업 UUID';
-- '오늘 다시 보지 않기'는 DB가 아니라 방문자 브라우저에 날짜별 저장합니다.
-- PC 4열 / 모바일 2열은 CSS 레이아웃이며 DB 컬럼이 아닙니다.

-- 5. 소식 등록과 상단 고정
select * from public.notices order by pinned desc,sort_order,published_at desc;
-- insert into public.notices(title,body,pinned) values('공지 제목','공지 내용',true);
-- update public.notices set pinned=true where id='소식 UUID';

-- 6. 예약 타임슬롯 / 파티룸 / 접수 / 승인 / 이용 완료
select * from public.booking_slots order by start_time;
select * from public.party_rooms order by sort_order;
select * from public.reservations where visit_date=(now() at time zone 'Asia/Seoul')::date order by visit_time,created_at;
-- 비회원 예약 접수는 Next.js 서버 API에서 입력 검증/요청 제한 후 서비스 키로 RPC 호출합니다.
-- select public.create_reservation(gen_random_uuid(), '2026-10-15', '10:00', '테스트예약자','01000000000',2,2,'visit',true);
-- 관리자 세션에서 확인한 UUID를 p_actor로 전달합니다. 클라이언트가 보낸 actor를 믿지 마세요.
-- select public.set_reservation_status('예약 UUID','confirmed','관리자 UUID');
-- select public.set_reservation_status('예약 UUID','completed','관리자 UUID');
-- select public.set_reservation_status('예약 UUID','cancelled','관리자 UUID');
-- 개인정보 없는 공개 월간 달력: 승인·이용완료 예약을 동일한 공개 예약으로 반환
select * from public.get_reservation_calendar(
  date_trunc('month',now() at time zone 'Asia/Seoul')::date,
  (date_trunc('month',now() at time zone 'Asia/Seoul')+interval '1 month - 1 day')::date
);

-- 7. 일일 매출 입력·수정: 기존 revision 확인 후 RPC 호출
select sale_date,card,cash,transfer,other,refund,gross_amount,net_amount,note,revision from public.daily_sales order by sale_date desc;
-- 신규 날짜 expected_revision=0, 수정이면 조회한 기존 revision을 전달합니다.
-- select public.save_daily_sale('2026-10-08',150000,30000,20000,0,10000,'오픈일',0,'관리자 UUID');
-- 환불이 매출보다 많은 날은 순매출이 음수일 수 있습니다.

-- 8. 일/주/월/요일/연도 매출 조회 (날짜 범위는 시작·종료일 포함)
select * from public.sales_summary('day','2026-01-01','2026-12-31');
select * from public.sales_summary('week','2026-01-01','2026-12-31');
select * from public.sales_summary('month','2026-01-01','2026-12-31');
select * from public.sales_summary('weekday','2026-01-01','2026-12-31');
select * from public.sales_summary('year','2022-01-01','2026-12-31');
-- 주간: 월~일, 요일별: 월~일 순서, 평균: 입력된 날짜 기준. 0원 기록은 포함, 미입력일은 제외.

-- 9. 카카오 알림톡 발송 대기 / 실패 조회
select id,reservation_id,event_type,audience,state,attempts,last_error from public.notification_outbox where state in ('pending','failed') order by available_at;
-- SQL은 대기열만 생성합니다. Solapi API 호출, 실패 재시도, 중복 발송 방지는 서버 워커에서 구현해야 합니다.
-- 매장 알림은 audience='staff', 고객 알림은 audience='customer'입니다.

-- 10. 매출/예약/콘텐츠 변경 이력
select table_name,record_id,operation,actor_id,created_at,before_data,after_data from public.audit_logs order by created_at desc limit 100;

-- 11. 관리자 계정 현황 (해시 제외)
select id,username,display_name,enabled,last_login_at,locked_until from public.admin_users;
-- update public.admin_users set enabled=false where username='사용 중지할 아이디';
-- 서비스 키 없이 admin_users, daily_sales, reservations, audit_logs는 조회할 수 없습니다.
