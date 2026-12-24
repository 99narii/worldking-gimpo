# 월드킹 Supabase 설정

## 파일

| 파일 | 용도 |
|---|---|
| `schema.sql` | **모든 기능의 테이블·함수·권한을 한 번에** 만듭니다. 새 프로젝트든 이미 설정된 프로젝트든 다시 실행해도 데이터는 유지됩니다. |
| `admin-account.sql` | 관리자 계정 만들기, 비밀번호 변경, 권한(대표/매니저), 계정 끄기 |
| `useful-queries.sql` | 오늘 예약, 대기 예약, 매출 집계, 직원·근태, 변경 기록 조회 |

## 처음 설정 / 기능이 바뀌었을 때

1. Supabase → **SQL Editor** → New query
2. `schema.sql` 전체 붙여넣기 → 아무것도 선택하지 않은 상태로 **Run**
3. (처음 한 번) `admin-account.sql`의 "계정 만들기"로 대표 계정(`role = 'owner'`)을 만듭니다.

## 환경변수 (`.env.local` / 배포 환경)

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
WORLDKING_SESSION_SECRET=32자_이상의_무작위_문자열
```

서비스 키·세션 키에는 `NEXT_PUBLIC_`을 붙이지 않습니다. 실제 키가 담긴 파일은 Git에 넣지 않습니다.
Supabase 환경변수가 없으면 개발 서버는 `.local-data/`의 파일에 저장합니다(운영 환경에서는 Supabase 필수).

## 화면 ↔ 테이블

| 화면 | 테이블 / 함수 |
|---|---|
| 관리자 로그인·권한 | `admin_users`, `authenticate_admin` (5회 실패 시 15분 잠금, 비밀번호 변경 시 세션 무효화) |
| 매출·정산 | `daily_sales`, `save_daily_sale`, `sales_summary` |
| 직원 관리, 직원 스케줄(`/schedule`) | `staff`, `save_staff` |
| 근태 관리 | `attendance_days`, `save_attendance_day` |
| 예약(단체·룸), 예약 관리 | `reservations`, `book_reservation`, `set_reservation_status` |
| 소식·이벤트(특별한 즐거움), 메인 팝업 | `notices`, `events`, `popups`, `content_revision`, `save_site_content` |
| 이벤트·팝업 이미지 | Storage 버킷 `site-media` (공개 읽기, 이미지 5MB) |
| 변경 기록 | `audit_logs` (비밀번호·연락처·예약자 이름 제외) |

**메인 히어로와 놀이공간 사진은 DB를 쓰지 않고 코드에 고정**되어 있습니다.
`public/` 폴더에 이미지를 넣고 `app/lib/site-data.ts`의 `HERO`, `GALLERY`에서 경로를 바꿉니다.

## 예약 규칙 (`book_reservation` = `app/lib/reservation-capacity.ts`)

- 어린이 3~200명, 보호자 1~99명, 오늘부터 180일 이내
- 단체 예약: 10:00~17:30 시작(30분 단위), 2시간 이용. 시작 시각에 이용 중인 어린이가 200명 이상이면 마감
- 파티룸 예약(미니룸은 현장 판매만): 10:00~20:30, 30분 단위, **최소 2시간**, 같은 룸 시간이 겹치면 불가(끝과 시작이 맞닿는 건 가능)
- 같은 날짜 접수는 DB 잠금으로 줄 세워 동시에 신청해도 초과되지 않습니다. 같은 요청을 두 번 보내도 한 건만 저장됩니다.
- 상태: 예약 신청 → 예약 확정 → 이용 완료, 신청·확정 상태에서 취소 가능
- 이용 완료 후 방문일로부터 1개월이 지난 예약은 관리자 화면을 열 때 삭제됩니다.
- 규칙을 바꿀 때는 SQL 함수와 TS 파일을 함께 바꾸고 `schema.sql`을 다시 실행합니다.

## 보안

- 모든 테이블에 RLS를 켜고 `anon`/`authenticated` 접근을 막았습니다. **Next.js 서버(service_role)만** 읽고 씁니다.
- 손님 화면 API(`/api/site`)는 예약자 연락처를 보내지 않고 이름 마지막 글자를 가립니다. 숨김·기간이 지난 이벤트·팝업도 보내지 않습니다.
- 관리자 API는 서버 세션을 확인한 뒤 관리자 ID를 `p_actor`로 넘깁니다. 직원·근태 API는 대표(`owner`)만 쓸 수 있습니다.
- Storage 버킷은 공개 읽기이므로 개인정보가 담긴 이미지는 올리지 않습니다.
