// CGKC engine tests.
//  1. 200 loads recalculated by the original KC-135 CG Calculator spreadsheet
//     (piecewise-curve breakpoints, tank limits, FUEL ERROR cases, random loads).
//  2. Number parsing rules.
//  3. Error / warning rules.
//  4. Fuzz: random and malformed input must never crash or produce an unflagged bad number.
const assert = require('assert');
const { calculate, parseNumber, TANKS } = require('../www/calc.js');
const cases = require('./spreadsheet_results.json');

let checks = 0;
const close = (a, b, label) => {
  checks++;
  assert.ok(typeof a === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${label}: app ${a} vs sheet ${b}`);
};

// ---------- 1. Spreadsheet parity ----------
let fuelErrorCases = 0;
cases.forEach(({ input, expected: e }, k) => {
  const r = calculate(input);
  const sheetFuelError = e.fuelMoment === 'FUEL ERROR';
  r.tanks.forEach((t, i) => {
    if (t.error) { checks++; assert.ok(sheetFuelError, `case ${k}: app flags ${t.id} but sheet does not`); return; }
    close(t.arm, e.tankArms[i], `case ${k} arm ${t.id}`);
    close(t.moment, e.tankMoments[i], `case ${k} moment ${t.id}`);
  });
  close(r.fuelWeight, e.fuelWeight, `case ${k} fuel weight`);
  close(r.adjustedWeight, e.adjustedWeight, `case ${k} adjusted weight`);
  if (sheetFuelError) {
    fuelErrorCases++;
    checks++;
    assert.ok(!r.ok && r.fuelMoment === null && r.percentMAC === null && r.cgArm === null, `case ${k}: sheet says FUEL ERROR, app gave a result`);
    return;
  }
  assert.ok(r.ok, `case ${k}: ${r.errors}`);
  close(r.fuelMoment, e.fuelMoment, `case ${k} fuel moment`);
  close(r.cargoMoment, e.cargoMoment, `case ${k} cargo moment`);
  close(r.adjustedMoment, e.adjustedMoment, `case ${k} adjusted moment`);
  close(r.cgArm, e.cgArm, `case ${k} CG arm`);
  close(r.percentMAC, e.percentMAC, `case ${k} %MAC`);
  checks++;
  assert.strictEqual(r.limitMessage, e.limitMessage, `case ${k} limit message`);
});

// ---------- 2. Number parsing ----------
const P = [
  ['', null], ['  ', null], [null, null], [undefined, null],
  ['1234', 1234], ['1234.5', 1234.5], ['-700', -700], ['+5', 5], ['.5', 0.5], ['5.', 5], ['0', 0],
  [' 1234 ', 1234], ['104,835', 104835], ['1,234,567.5', 1234567.5], ['\u2212700', -700],
  ['6,7', 6.7], ['78892,3', 78892.3], ['12,50', 12.5], ['1 234', 1234],
  [42, 42], [6.7, 6.7]
];
P.forEach(([inp, out]) => { checks++; assert.strictEqual(parseNumber(inp), out, `parse ${JSON.stringify(inp)}`); });
['1e5', '0x10', 'Infinity', '-Infinity', 'NaN', '1.234,5', '12abc', 'abc', '--5', '5-', '1,23,4', '.', '-', ',', '1..2', '0b11', '1_000']
  .forEach(inp => { checks++; assert.ok(Number.isNaN(parseNumber(inp)), `should reject ${inp}`); });
[Infinity, -Infinity, NaN].forEach(inp => { checks++; assert.ok(Number.isNaN(parseNumber(inp)), `should reject ${inp}`); });

// ---------- 3. Error / warning rules ----------
const base = { basicWeight: 100000, basicMoment: 80000, density: 6.7, fuel: {}, cargo: [] };
const ok = (inp, msg) => { checks++; assert.ok(calculate(inp).ok, msg); };
const bad = (inp, msg) => { checks++; assert.ok(!calculate(inp).ok, msg); };
ok(base, 'base OK');
ok({ ...base, basicWeight: '100,000', basicMoment: '80,000.0' }, 'thousands separators');
ok({ ...base, density: '' }, 'blank density defaults to 6.7');
checks++; assert.strictEqual(calculate({ ...base, density: '' }).density, 6.7);
TANKS.forEach(t => {
  ok({ ...base, fuel: { [t.id]: t.maxWeight } }, `${t.id} exactly at max`);
  bad({ ...base, fuel: { [t.id]: t.maxWeight + 0.1 } }, `${t.id} over max`);
  bad({ ...base, fuel: { [t.id]: -1 } }, `${t.id} negative`);
  bad({ ...base, fuel: { [t.id]: '1e3' } }, `${t.id} exponent rejected`);
});
bad({ ...base, basicWeight: '' }, 'basic weight required');
bad({ ...base, basicMoment: '' }, 'basic moment required');
bad({ ...base, basicWeight: 0 }, 'basic weight > 0');
bad({ ...base, basicMoment: -5 }, 'basic moment > 0');
bad({ ...base, density: 0 }, 'density > 0');
bad({ ...base, density: 'abc' }, 'density numeric');
bad({ ...base, cargo: [{ weight: 500 }] }, 'cargo weight without arm');
bad({ ...base, cargo: [{ arm: 500 }] }, 'cargo arm without weight');
bad({ ...base, cargo: [{ weight: -700, arm: -500 }] }, 'negative arm rejected');
ok({ ...base, cargo: [{ weight: -700, arm: 500 }] }, 'removed item OK');
ok({ ...base, cargo: [{ weight: 0 }] }, 'weight 0 with no arm = unused row');
ok({ ...base, cargo: [{ desc: 'note only' }] }, 'description only = unused row');
ok({ ...base, cargo: [{ weight: 100, arm: 0 }] }, 'arm 0 allowed (as in spreadsheet)');
bad({ ...base, cargo: [{ weight: -200000, arm: 500 }] }, 'adjusted weight <= 0');
checks++; assert.strictEqual(calculate({ ...base, density: 67 }).warnings.length, 1, 'density typo warning');
checks++; assert.strictEqual(calculate({ ...base, density: 6.7 }).warnings.length, 0, 'no warning for 6.7');
ok({ ...base, density: 67 }, 'density warning does not block');
{ // aft limit boundary: 36.99 % within, 37.01 % exceeds
  const w = 100000, at = pct => calculate({ basicWeight: w, basicMoment: w * (786.2 + pct * 2.419) / 1000, fuel: {}, cargo: [] });
  checks++; assert.strictEqual(at(36.99).limitMessage, 'USE T.O. LIMITS', '36.99% within limit');
  checks++; assert.strictEqual(at(37.01).limitMessage, 'EXCEEDS AFT C.G. LIMIT', '37.01% exceeds');
}

// ---------- 4. Fuzz ----------
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const junk = ['', ' ', '-', 'abc', '1e9', '0x1f', '∞', '😀', '١٢٣', '<script>', '1,2,3', '.', '-0', '99999999999999999999', null, undefined, {}, [], true];
const val = (max) => {
  const k = rnd();
  if (k < 0.15) return junk[Math.floor(rnd() * junk.length)];
  if (k < 0.3) return String(Math.round(rnd() * max));
  if (k < 0.4) return (rnd() * max * 2 - max).toFixed(2);
  return Math.round(rnd() * max);
};
for (let i = 0; i < 20000; i++) {
  const fuel = {};
  TANKS.forEach(t => { fuel[t.id] = val(t.maxWeight * 1.1); });
  const cargo = Array.from({ length: Math.floor(rnd() * 20) }, () => ({ desc: 'x', weight: val(20000) * (rnd() < 0.3 ? -1 : 1), arm: val(2000) }));
  const inp = { basicWeight: val(120000), basicMoment: val(100000), density: rnd() < 0.8 ? val(8) : '', fuel, cargo };
  let r;
  try { r = calculate(inp); } catch (e) { throw new Error('crash on ' + JSON.stringify(inp) + ': ' + e.message); }
  checks++;
  if (r.ok) {
    assert.ok(isFinite(r.percentMAC) && isFinite(r.cgArm) && r.adjustedWeight > 0, 'ok result must be finite: ' + JSON.stringify(inp));
    r.tanks.forEach(t => assert.ok(isFinite(t.arm) && isFinite(t.moment)));
  } else {
    assert.ok(r.errors.length > 0 && r.percentMAC === null, 'not ok must explain and show no %MAC');
  }
}

console.log(`OK: ${cases.length} spreadsheet cases (${fuelErrorCases} FUEL ERROR), parsing, rules and 20,000 fuzz inputs — ${checks} checks passed`);
