import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const exports = {};
new Function('exports', ts.transpileModule(fs.readFileSync('app/lib/attendance.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(exports);
const { validateAttendanceDay: validate, workedMinutes, summarizeStaff, formatMinutes } = exports;
const row = (name, extra = {}) => ({ id: `id-${name.length}${name.charCodeAt(0) || 0}`, name, status: 'work', start: '09:30', end: '21:00', breakMinutes: 60, note: '', ...extra });
assert.equal(workedMinutes(row('a')), 630);
assert.equal(workedMinutes(row('a', { status: 'off' })), 0);
assert.equal(formatMinutes(630), '10시간 30분');
const ok = validate({ date: '2026-12-01', entries: [row('김'), row('이', { status: 'absent', start: '10:00' })], expectedRevision: 0 });
assert.deepEqual(ok.entries[1], { id: ok.entries[1].id, name: '이', status: 'absent', start: '', end: '', breakMinutes: 0, note: '' });
assert.throws(() => validate({ date: '2026-12-01', entries: [row('김'), row('김')], expectedRevision: 0 }), /중복/);
assert.throws(() => validate({ date: '2026-12-01', entries: [row('김', { end: '09:00' })], expectedRevision: 0 }), /퇴근/);
assert.throws(() => validate({ date: '2026-12-01', entries: [row('김', { start: '' })], expectedRevision: 0 }), /출근/);
assert.throws(() => validate({ date: '2026-12-01', entries: [row('', {})], expectedRevision: 0 }), /이름/);
assert.throws(() => validate({ date: '2026-02-30', entries: [], expectedRevision: 0 }), /근무일/);
const days = [
  { date: '2026-12-01', entries: [row('김'), row('이', { status: 'late', start: '10:00' })] },
  { date: '2026-12-02', entries: [row('김', { status: 'off', start: '', end: '', breakMinutes: 0 })] },
  { date: '2026-11-30', entries: [row('김')] },
];
assert.deepEqual(summarizeStaff(days, '2026-12-01', '2026-12-31').map((s) => [s.name, s.days, s.minutes, s.late, s.off]), [['김', 1, 630, 0, 1], ['이', 1, 600, 1, 0]]);
console.log('PASS: worked minutes, validation (duplicates, times, names, dates), off/absent normalisation, monthly staff summary');
