import { existsSync, readFileSync, appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
const current = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '';
if (/^WORLDKING_ADMIN_PASSWORD_HASH=[\t ]*[\"\']?[^\s\"\']+/m.test(current)) {
  console.log('관리자 계정이 이미 설정되어 있습니다. 기존 설정을 유지합니다.');
  process.exit(0);
}
const username = process.env.ADMIN_SETUP_ID || 'admin';
if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username)) throw new Error('아이디는 영문·숫자·_.- 3~40자리여야 합니다.');
const password = randomBytes(15).toString('base64url');
const salt = randomBytes(16).toString('hex');
const hash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
const secret = /^WORLDKING_SESSION_SECRET=[\t ]*[\"\']?[^\s\"\']+/m.test(current) ? '' : `WORLDKING_SESSION_SECRET=${randomBytes(48).toString('hex')}\n`;
appendFileSync('.env.local', `\n# Server-only administrator settings\nWORLDKING_ADMIN_ID=${username}\nWORLDKING_ADMIN_PASSWORD_HASH='${hash.replaceAll('$','\\$')}'\n${secret}`, { mode: 0o600 });
mkdirSync('.local-data', { recursive: true });
writeFileSync('.local-data/admin-access.txt', `월드킹 로컬 관리자\n주소: http://localhost:3000/admin\n아이디: ${username}\n비밀번호: ${password}\n\n이 파일과 .env.local은 Git에 등록하지 마세요.\nSupabase 연결 후에는 supabase/02-admin-account.sql로 생성한 계정을 사용합니다.\n`, { mode: 0o600 });
console.log('관리자 계정을 생성했습니다. 로그인 정보: .local-data/admin-access.txt');
