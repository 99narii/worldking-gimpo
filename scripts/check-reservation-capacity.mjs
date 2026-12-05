import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';
const exports = {};
new Function('exports', ts.transpileModule(fs.readFileSync('app/lib/reservation-capacity.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(exports);
const { bookedChildren: booked, assertReservationCapacity: check, partyRoomTaken: roomTaken } = exports;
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
const party = (id, time, partyRoom, status = 'pending') => ({ ...row(id, time, 10, status), type: 'party', partyRoom });
const roomA = [party('p1', '13:00', '파티룸 A')];
for (const time of ['11:30', '13:00', '14:30']) assert.equal(roomA.length && roomTaken(roomA, date, time, '파티룸 A'), true);
for (const time of ['11:00', '15:00']) assert.equal(roomTaken(roomA, date, time, '파티룸 A'), false);
assert.equal(roomTaken(roomA, date, '13:00', '파티룸 B'), false);
assert.equal(roomTaken([party('p1', '13:00', '파티룸 A', 'cancelled')], date, '13:00', '파티룸 A'), false);
assert.throws(() => check(roomA, party('p2', '14:00', '파티룸 A')));
assert.doesNotThrow(() => check(roomA, party('p2', '14:00', '파티룸 B')));
assert.doesNotThrow(() => check(roomA, roomA[0])); // approval excludes self
console.log('PASS: arrival-time occupancy, earlier slots remain open, children-only, exactly 200 closed, 10 + 200 accepted, crossing accepted, subsequent bookings blocked, approval, cancellation, party room overlap');
