// Checks the CGKC engine against results recalculated by the original
// KC-135 CG Calculator spreadsheet (40 random loads, see spreadsheet_results.json),
// plus the spreadsheet's error rules.
const assert = require('assert');
const { calculate } = require('../www/calc.js');
const cases = require('./spreadsheet_results.json');
const close = (a, b, label) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${label}: app ${a} vs sheet ${b}`);

let n = 0;
cases.forEach(({ input, expected: e }, k) => {
  const r = calculate(input);
  assert.ok(r.ok, `case ${k}: ${r.errors}`);
  r.tanks.forEach((t, i) => { close(t.arm, e.tankArms[i], `case ${k} arm ${t.id}`); close(t.moment, e.tankMoments[i], `case ${k} moment ${t.id}`); });
  close(r.fuelMoment, e.fuelMoment, `case ${k} fuel moment`);
  close(r.cargoMoment, e.cargoMoment, `case ${k} cargo moment`);
  close(r.adjustedWeight, e.adjustedWeight, `case ${k} adjusted weight`);
  close(r.adjustedMoment, e.adjustedMoment, `case ${k} adjusted moment`);
  close(r.cgArm, e.cgArm, `case ${k} CG arm`);
  close(r.percentMAC, e.percentMAC, `case ${k} %MAC`);
  assert.strictEqual(r.limitMessage, e.limitMessage, `case ${k} limit message`);
  n++;
});

// Error rules
const base = { basicWeight: 100000, basicMoment: 80000, density: 6.7, fuel: {}, cargo: [] };
assert.ok(calculate(base).ok);
assert.ok(!calculate({ ...base, fuel: { res1: 3201 } }).ok, 'over max reserve -> FUEL ERROR');
assert.ok(calculate({ ...base, fuel: { res1: 3200 } }).ok, 'exactly max is allowed');
assert.ok(!calculate({ ...base, fuel: { upr: 16101 } }).ok, 'over max upper deck -> FUEL ERROR');
assert.ok(!calculate({ ...base, cargo: [{ weight: 500 }] }).ok, 'cargo weight without arm -> CARGO ERROR');
assert.ok(!calculate({ ...base, cargo: [{ weight: -700, arm: -500 }] }).ok, 'negative arm rejected');
assert.ok(calculate({ ...base, cargo: [{ weight: -700, arm: 500 }] }).ok, 'removed item OK');
assert.ok(!calculate({ ...base, basicWeight: '' }).ok, 'basic weight required');
console.log(`OK: ${n} spreadsheet cases + error rules passed`);
