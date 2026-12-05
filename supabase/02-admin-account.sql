-- 01-schema.sql 적용 후 SQL Editor에서 실행하세요.
-- 아래 아이디와 비밀번호를 직접 바꿉니다. 앱의 로컬 비밀번호와 별도 계정입니다.
-- 이 파일에 실제 비밀번호를 기록한 상태로 Git에 커밋하지 마세요.
do $$
declare
  admin_id text := 'admin';
  admin_password text := 'REPLACE_WITH_YOUR_PASSWORD';
begin
  if admin_password='REPLACE_WITH_YOUR_PASSWORD' or length(admin_password)<12 or octet_length(admin_password)>72 then
    raise exception '12자 이상, 72바이트 이하의 새 관리자 비밀번호로 교체하세요.';
  end if;
  insert into public.admin_users(username,password_hash,display_name)
  values(admin_id,extensions.crypt(admin_password,extensions.gen_salt('bf',12)),'김포점 관리자');
  -- 중복 아이디가 있으면 실패합니다. 기존 계정의 암호를 자동으로 덮어쓰지 않습니다.
end $$;

-- 비밀번호 변경이 필요할 때만 아래 예시를 편집하여 따로 실행합니다.
-- update public.admin_users
-- set password_hash=extensions.crypt('새로운_12자이상_비밀번호',extensions.gen_salt('bf',12))
-- where username='admin';
-- 비밀번호 변경/계정 비활성화 시 기존 로그인 세션은 자동으로 무효화됩니다.
