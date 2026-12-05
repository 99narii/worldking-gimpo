import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const exports = {};
new Function('exports', 'require', ts.transpileModule(fs.readFileSync('app/lib/payroll.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(exports, () => ({}));
const { calculatePay, weeklyHoliday, deductionsFor } = exports;
const W = 10320;
const day = (date, hours, absent = false) => ({ date, minutes: hours * 60, absent });
// 2026-12-07 (Mon) ~ 2026-12-13 (Sun)
const week = (start, hoursList) => hoursList.map((h, i) => day(`2026-12-${String(start + i).padStart(2, '0')}`, h));
assert.deepEqual(weeklyHoliday(week(7, [4, 4, 4, 4, 4, 0, 0]), '2026-12', W), { pay: 41280, weeks: 1 }); // 20h → 4h분
assert.deepEqual(weeklyHoliday(week(7, [4, 4, 4, 2, 0, 0, 0]), '2026-12', W), { pay: 0, weeks: 0 }); // 14h → 없음
assert.deepEqual(weeklyHoliday(week(7, [8, 8, 8, 8, 8, 8, 0]), '2026-12', W), { pay: 82560, weeks: 1 }); // 48h → 8h 상한
const withAbsence = week(7, [5, 5, 5, 5, 0, 0, 0]); withAbsence[4] = day('2026-12-11', 0, true);
assert.equal(weeklyHoliday(withAbsence, '2026-12', W).pay, 0); // 결근 있으면 없음
// 11/30(월)~12/6(일) 주는 12월에 포함, 11월 근무도 합산
const boundary = [day('2026-11-30', 8), day('2026-12-01', 8)];
assert.equal(weeklyHoliday(boundary, '2026-12', W).pay, Math.round(16 / 40 * 8 * W));
assert.equal(weeklyHoliday(boundary, '2026-11', W).pay, 0);
// 12/28(월)~1/3(일) 주는 1월 소속 → 12월엔 없음
assert.equal(weeklyHoliday(week(28, [8, 8, 8, 0]), '2026-12', W).pay, 0);
// 공제
assert.deepEqual(deductionsFor('business', 1_000_000, [], W).map((d) => d.amount), [30000, 3000]);
assert.deepEqual(deductionsFor('insurance', 1_000_000, [], W).map((d) => d.amount), [47500, 35950, 4720, 9000]);
assert.deepEqual(deductionsFor('none', 1_000_000, [], W), []);
assert.deepEqual(deductionsFor('daily', 82560, [day('2026-12-07', 8)], W).map((d) => d.amount), [740, 0, 0]); // 15만원 이하 소득세 0
assert.equal(deductionsFor('daily', 0, [day('2026-12-07', 20)], 10000)[1].amount, 1350); // (200,000-150,000)×2.7%
// 합계
const crew = { role: 'crew', hourlyWage: W, monthlySalary: 0, taxType: 'business', hireDate: '', leaveDate: '' };
const pay = calculatePay(week(7, [4, 4, 4, 4, 4, 0, 0]), '2026-12', crew);
assert.equal(pay.basePay, 206400); assert.equal(pay.weeklyHolidayPay, 41280); assert.equal(pay.gross, 247680);
assert.equal(pay.totalDeduction, 7430 + 740); assert.equal(pay.net, 247680 - 8170);
// 매니저: 근무시간과 무관하게 월급, 주휴 없음, 월 중 입사는 일할
const manager = { role: 'manager', hourlyWage: W, monthlySalary: 3_100_000, taxType: 'none', hireDate: '', leaveDate: '' };
const full = calculatePay(week(7, [8, 8, 8, 8, 8, 0, 0]), '2026-12', manager);
assert.equal(full.basePay, 3_100_000); assert.equal(full.weeklyHolidayPay, 0); assert.equal(full.basis, 'monthly'); assert.equal(full.proratedDays, null);
const half = calculatePay([], '2026-12', { ...manager, hireDate: '2026-12-17' }); // 17~31 = 15/31일
assert.equal(half.basePay, Math.round(3_100_000 * 15 / 31)); assert.deepEqual(half.proratedDays, { employed: 15, total: 31 });
assert.equal(calculatePay([], '2026-12', { ...manager, leaveDate: '2026-11-30' }).basePay, 0);
console.log('PASS: 주휴수당 (15h 기준, 40h 상한, 결근, 월 경계), 3.3%, 4대보험, 일용직, 신고X, 합계, 매니저 월급·일할');
