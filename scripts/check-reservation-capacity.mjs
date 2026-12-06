import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const load = (path, require = () => ({})) => {
  const exports = {};
  new Function('exports', 'require', ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(exports, require);
  return exports;
};
const siteData = load('app/lib/site-data.ts');
const storeInfo = JSON.parse(fs.readFileSync('app/lib/store-info.json', 'utf8'));
const exports = load('app/lib/reservation-capacity.ts', (name) => (name === './site-data' ? siteData : name === './store-info.json' ? { default: storeInfo, ...storeInfo } : {}));
const { bookedChildren: booked, assertReservationCapacity: check, roomBusy } = exports;
const date = '2026-10-09';
const row = (id, time, children, status = 'pending') => ({ id, date, time, children, adults: 50, status, name: '검증', phone: '', type: 'group' });
const full = row('full', '11:00', 200);
assert.equal(booked([full],date,'10:00'),0);
assert.doesNotThrow(()=>check([full],row('earlier','10:00',200)));
const reported = [row('a','15:00',200),row('b','16:00',200),row('c','16:00',10)];
assert.doesNotThrow(()=>check(reported,row('earlier','14:00',200)));
for(const time of ['15:00','16:00','17:00']) assert.throws(()=>check(reported,row('next',time,10)));
assert.equal(booked(reported,date,'18:00'),0);
for (const time of ['11:00', '12:00']) assert.equal(booked([full], date, time), 200);
assert.equal(booked([full], date, '13:00'), 0);
assert.equal(booked([full], '2026-10-10', '11:00'), 0);
assert.equal(booked([{ ...full, status: 'cancelled' }], date, '11:00'), 0);
assert.equal(booked([row('a','10:00',100),row('b','12:00',100)],date,'11:00'),100);
assert.equal(booked([row('a','10:00',100),row('b','11:00',80)],date,'11:00'),180);
assert.doesNotThrow(()=>check([],full));
assert.doesNotThrow(()=>check([full],full));
assert.throws(()=>check([full],row('other','12:00',10))); // exactly 200 is closed
assert.doesNotThrow(()=>check([row('a','15:00',10)],row('b','15:00',200))); // do not limit to the remaining 190
assert.throws(()=>check([row('a','15:00',10),row('b','15:00',200)],row('c','15:00',10)));
assert.doesNotThrow(()=>check([row('a','15:00',199)],row('b','15:00',200)));
const crossing = [row('a','11:00',191),row('b','11:00',10)];
assert.doesNotThrow(()=>check(crossing.slice(0,1),crossing[1])); // first crossing accepted
for(const time of ['11:00','12:00'])assert.throws(()=>check(crossing,row('next',time,10)));
assert.doesNotThrow(()=>check(crossing,row('next','13:00',10)));
assert.doesNotThrow(()=>check(crossing,crossing[1])); // approval excludes self
assert.throws(()=>check([],row('invalid','11:00',201))); // per-booking limit unchanged
assert.doesNotThrow(()=>check([],row('min3','11:00',3))); // 어린이 최소 3명
assert.throws(()=>check([],row('min2','11:00',2)));
assert.doesNotThrow(()=>check([],{...row('g99','11:00',10),adults:99})); // 보호자 99명까지
assert.throws(()=>check([],{...row('g100','11:00',10),adults:100})); // 100명은 불가
assert.throws(()=>check([],{...row('g0','11:00',10),adults:0}));
const party = (id, time, endTime, partyRoom, status = 'pending') => ({ ...row(id, time, 10, status), type: 'party', partyRoom, endTime });
// 룸은 룸별로 [시작, 종료) 시간이 겹치면 예약 불가
const busy = [party('p1', '13:00', '15:00', '미니룸1')];
assert.equal(roomBusy(busy, date, '미니룸1', '12:00', '13:00'), false); // 끝과 시작이 맞닿는 건 가능
assert.equal(roomBusy(busy, date, '미니룸1', '15:00', '16:00'), false);
assert.equal(roomBusy(busy, date, '미니룸1', '12:30', '13:30'), true);
assert.equal(roomBusy(busy, date, '미니룸1', '14:30', '15:30'), true);
assert.equal(roomBusy(busy, date, '미니룸2', '13:00', '15:00'), false); // 다른 룸은 무관
assert.equal(roomBusy([party('c', '13:00', '15:00', '미니룸1', 'cancelled')], date, '미니룸1', '13:00', '15:00'), false);
assert.equal(roomBusy([{ ...party('old', '13:00', undefined, '파티룸 A') }], date, '파티룸', '14:30', '15:00'), true); // 예전 데이터: 파티룸 A = 파티룸, 종료 없으면 2시간
assert.throws(() => check(busy, party('p2', '14:00', '16:00', '미니룸1')));
assert.doesNotThrow(() => check(busy, party('p2', '15:00', '17:30', '미니룸1')));
assert.doesNotThrow(() => check(busy, party('p2', '13:00', '15:00', '미니룸2')));
assert.doesNotThrow(() => check(busy, busy[0])); // 승인 시 자기 자신 제외
assert.throws(() => check([], party('x', '13:00', '13:00', '미니룸1'))); // 종료 > 시작
assert.throws(() => check([], party('x', '13:15', '14:00', '미니룸1'))); // 30분 단위
assert.throws(() => check([], party('x', '19:30', '21:00', '파티룸'))); // 마감(20:30) 넘김
assert.throws(() => check([], party('x', '09:30', '11:00', '파티룸'))); // 오픈 전
assert.throws(() => check([], party('x', '13:00', '15:00', '미니룸5'))); // 없는 룸
assert.doesNotThrow(() => check([], party('x', '18:30', '20:30', '파티룸')));
assert.throws(() => check([], party('x', '13:00', '14:30', '미니룸1'))); // 최소 2시간
assert.doesNotThrow(() => check([], party('x', '13:00', '15:30', '미니룸1')));
console.log('PASS: arrival-time occupancy, earlier slots remain open, children-only, exactly 200 closed, 10 + 200 accepted, crossing accepted, subsequent bookings blocked, approval, cancellation, per-room time overlap, 30-min/open-close validation');
