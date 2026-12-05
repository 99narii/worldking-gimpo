-- 관리자 계정 관리 (schema.sql 실행 후)
-- 필요한 부분만 골라 값을 바꿔 실행하세요. 실제 비밀번호를 넣은 채로 이 파일을 저장·커밋하지 마세요.
-- role: 'owner'(대표: 직원 관리·근태 관리까지) / 'manager'(매니저: 그 외 메뉴)

-- 계정 목록
select username, display_name, role, enabled, last_login_at from public.admin_users order by created_at;

-- 계정 만들기
-- insert into public.admin_users (username, password_hash, display_name, role)
-- values ('manager1', extensions.crypt('비밀번호', extensions.gen_salt('bf', 12)), '홍길동 매니저', 'manager');

-- 비밀번호 바꾸기 (그 계정은 즉시 로그아웃)
-- update public.admin_users set password_hash = extensions.crypt('새비밀번호', extensions.gen_salt('bf', 12)) where username = 'manager1';

-- 권한 바꾸기
-- update public.admin_users set role = 'owner' where username = 'manager1';

-- 계정 끄기 / 다시 켜기 (끄면 즉시 로그인 차단)
-- update public.admin_users set enabled = false where username = 'manager1';
-- update public.admin_users set enabled = true  where username = 'manager1';

-- 로그인 5회 실패로 잠긴 계정 풀기
-- update public.admin_users set failed_attempts = 0, locked_until = null where username = 'manager1';
