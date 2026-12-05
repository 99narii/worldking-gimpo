# 월드킹 Supabase 설정

## 먼저 실행할 파일

Supabase 프로젝트의 **SQL Editor**에서 다음 순서로 실행합니다.

1. `01-schema.sql` 전체 실행: 테이블, 제약 조건, 정렬 인덱스, RLS, 함수, Storage 버킷, 기본 공간·타임슬롯을 생성합니다. 같은 프로젝트에서 다시 실행해도 기존 데이터를 삭제하지 않습니다.
2. `02-admin-account.sql`: `admin_id`, `admin_password`를 변경한 후 실행합니다. 비밀번호는 12자 이상, UTF-8 기준 72바이트 이하입니다. 예시 문자열 그대로 실행하면 중단됩니다. 기존 아이디는 자동 덮어쓰지 않습니다.
3. `03-feature-queries.sql`: 기능별 조회/수정 예시와 매출 집계 쿼리입니다. 쓰기 예시는 주석 처리되어 있으므로 필요한 문장만 편집하여 실행합니다.
4. `06-attendance.sql`: 관리자 근태 관리 테이블(`attendance_days`)과 저장 함수(`save_attendance_day`)를 만듭니다. 하루 1행에 근무자 목록을 JSON 배열로 저장합니다.

`01-schema.sql`은 새 프로젝트에 맞춘 초기 스키마입니다. 동일한 이름으로 다른 구조의 테이블이 이미 있는 프로젝트는 사전 비교가 필요합니다. SQL Editor의 postgres 권한은 RLS를 우회하므로, 비회원 권한 검증은 `anon` 역할로 별도 확인해야 합니다.

## 환경변수

서버의 `.env.local` 또는 배포 환경변수에 설정합니다.

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_SERVICE_ROLE_KEY
WORLDKING_SESSION_SECRET=32자_이상의_충분히_긴_무작위_문자열
```

서비스 역할 키와 세션 시크릿은 **NEXT_PUBLIC_ 접두사를 붙이지 않습니다.** 실제 키가 담긴 파일은 Git에 넣지 않습니다. 세션 키는 `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`로 생성할 수 있습니다. 변경하면 기존 세션이 무효화됩니다.

환경변수 변경 후 개발 서버를 다시 시작하고 `/admin`에 접속합니다. Supabase 연결 시에는 `02-admin-account.sql`에서 만든 계정으로 로그인합니다. **이 구현은 Supabase Auth 이메일 로그인이 아니라 자체 관리자 계정 + Next.js 서버 세션 방식입니다.** Supabase Authentication 메뉴에 계정을 따로 만들 필요가 없습니다.

## 현재 앱에서 연결되는 범위

| 기능 | 현재 저장 위치 | Supabase 환경변수 설정 후 |
|---|---|---|
| 관리자 로그인 | 서버 환경변수의 scrypt 해시 | `admin_users` + `authenticate_admin` RPC 자동 사용 |
| 일일 매출·수정 | 개발 서버 `.local-data/daily-sales.json` | `daily_sales` + `save_daily_sale` RPC 자동 사용 |
| 일·주·월·요일·연도 집계 | 관리자만 접근하는 매출 API → 화면 집계 | 동일한 매출 API의 DB 기록을 집계; SQL 집계도 `sales_summary`로 별도 제공 |
| 공간·갤러리·히어로·팝업·이벤트·소식 | 기존 브라우저 IndexedDB | **이번 작업은 스키마와 쿼리를 준비한 단계. 기존 콘텐츠 화면의 서버 CRUD 연결/데이터 이전은 별도 필요** |
| 예약 접수·상태 변경 | 기존 브라우저 IndexedDB | **이번 작업은 테이블·상태 전이·공개 달력 RPC 준비 단계. 기존 예약 API 전환은 별도 필요** |
| 카카오 알림톡 | 연결 안 됨 | DB 변경으로 대기열만 생성. Solapi 호출 워커·발송 정책·재시도 구현은 별도 필요 |

SQL 실행만으로 현재 브라우저에 저장된 콘텐츠나 이미지가 DB로 자동 이전되지는 않습니다. 기존 IndexedDB ID에는 `play`, `welcome`, `demo-r1` 같은 문자열이 있으므로 UUID로 새로 생성하고 이미지의 부모 ID를 재매핑해야 합니다. 사진·영상의 data URL은 Storage API로 업로드한 후 `image_url`, `video_url`, `storage_path`로 바꿉니다.

운영 환경에서는 파일 매출 저장을 허용하지 않으며 Supabase가 없으면 매출 API가 503을 반환합니다. 개발 서버 파일 저장은 단일 프로세스 검증용입니다. 다른 컴퓨터·배포 환경으로 공유되지 않습니다. 기존 브라우저 저장 콘텐츠는 보안 저장소가 아니므로 실고객 예약 정보를 입력하기 전에 위 서버 연결 작업을 완료해야 합니다.

## 기능별 테이블

| 기능 | 테이블/함수 | 주요 사항 |
|---|---|---|
| 관리자 | `admin_users`, `authenticate_admin` | bcrypt 해시, 계정 비활성화, 실패 잠금, 비밀번호 변경 시 세션 무효화 |
| 공통 안내 | `site_settings` | 로고·지점명·상단 배너·주소·전화·이용 시간·요금·지도·인스타그램 URL |
| 놀이공간 | `spaces`, `space_images` | 공간명/소개, 사진명/설명, 공개 여부, `sort_order` 정렬 |
| 히어로 | `hero_settings` | 이미지/영상, 영상 커버, 문구, 예약 버튼 |
| 팝업 | `popups` | 시작/종료일, 이미지, 내용, 내부 링크, 순서, 공개 여부 |
| 이벤트 | `events` | 정사각 이미지, 본문, 기간, 순서; 4열/2열은 화면 CSS |
| 소식 | `notices` | 등록일, 공개 여부, 고정 우선 정렬 |
| 예약 설정 | `booking_slots`, `party_rooms` | 타임슬롯, 선택 정원, 파티룸 정보 |
| 예약 | `reservations` | 대기→승인→완료, 취소, 동의 시각·버전, idempotency용 `request_id` |
| 공개 달력 | `get_reservation_calendar` | 최대 63일, 승인·완료만, 이름 마스킹, 전화번호/완료상태 제외 |
| 정산 | `daily_sales`, `save_daily_sale`, `sales_summary` | 일 1건, 수단별 매출·환불, 순매출, 수정 충돌 방지 |
| 알림톡 | `notification_outbox` | 예약 접수/승인/취소 이벤트, 고객/매장 대상, 시도·성공·실패 기록 |
| 변경 기록 | `audit_logs` | 주요 콘텐츠·예약·매출 변경 전후 기록; 비밀번호·전화번호 제외 |
| 미디어 | Storage `site-media` | 공개 읽기, 서버 업로드, 최대 20MB; 앱은 이미지 5MB·영상 20MB 제한 |

## 보안 및 연결 방식

- `/admin`은 서버에서 세션을 확인합니다. 비밀번호 비교도 서버에서만 진행합니다.
- 쿠키는 HttpOnly, SameSite=Strict, 운영 환경 Secure이며 8시간 만료입니다. 로그인·로그아웃·매출 저장은 동일 Origin 요청만 받습니다.
- Supabase 계정은 실패 5회 시 15분 잠금됩니다. Next.js에도 간단한 프로세스 내 요청 제한이 있으며, 멀티 인스턴스 전체 제한은 DB 잠금과 별도 플랫폼 설정을 사용합니다.
- `anon`/`authenticated`는 공개된 콘텐츠만 읽을 수 있습니다. 관리자·예약 원본·매출·발송 기록·감사 기록에는 직접 접근할 수 없습니다.
- 쓰기 RPC와 관리자 인증 RPC는 `service_role`에만 실행 권한이 있습니다. SQL Editor의 postgres 권한에서는 직접 실행 가능합니다.
- Next.js 서버는 먼저 관리자 세션을 검증하고, 세션의 관리자 UUID를 `p_actor`로 전달해야 합니다. 서비스 키를 가지고 있다는 것만으로 일반 사용자 요청을 신뢰하면 안 됩니다.
- 직접 예약 상태 UPDATE 대신 `set_reservation_status`를 사용해야 같은 타임슬롯 승인 정원 검사가 직렬화됩니다. 날짜/시간/인원 변경은 승인 취소 또는 별도 재검증 경로를 통해 처리합니다.
- 사진 삭제 시 `space_images` 행 삭제와 Storage API 파일 삭제를 각각 처리합니다. 공개 버킷의 이미지는 URL을 아는 사람이 접근 가능하므로 개인정보 파일을 저장하지 않습니다.

## 정산 기준

- 카드·현금·계좌이체·기타는 원 단위 정수, 항목당 0~10억 원입니다.
- 총매출 = 카드 + 현금 + 계좌이체 + 기타. 순매출 = 총매출 - 환불. 환불이 많은 날은 음수가 될 수 있습니다.
- 날짜는 한국 영업일 기준이며 미래 매출일 입력은 허용하지 않습니다.
- 같은 날짜는 수정하며 중복 가산하지 않습니다. 기존 `revision`을 `p_expected_revision`으로 보내야 하며, 다른 창에서 수정했으면 409/SQLSTATE 40001로 거절합니다.
- 주간은 월요일~일요일입니다. 조회 기간에 포함된 날짜의 금액만 합산하므로 경계 주는 일부 날짜만 포함할 수 있습니다.
- 요일별 평균은 입력된 날짜 수로 나눕니다. 명시적인 0원 영업일은 포함하고 미입력일은 제외합니다.
- 입장료/파티룸 예약 건수로 매출을 추정하지 않습니다. 매출은 실제 입력한 수납 금액을 기준으로 합니다. 세금·지출·순이익 계산은 포함하지 않습니다.

## 로컬 관리자 계정

```bash
node scripts/setup-admin.mjs
```

새 계정의 아이디·임시 비밀번호는 `.local-data/admin-access.txt`에 기록됩니다. 이미 설정된 로컬 계정은 스크립트가 덮어쓰지 않습니다. `.env.local`에는 해시와 세션 키만 저장하며, 설정 파일과 접근 정보 파일은 Git에서 제외됩니다.

## 참고한 공식 문서

- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)
- [Supabase Storage 접근 제어](https://supabase.com/docs/guides/storage/security/access-control)
- [PostgreSQL pgcrypto](https://www.postgresql.org/docs/current/pgcrypto.html)
