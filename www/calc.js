/*
 * CGKC calculation engine.
 * A line-for-line port of the KC-135 CG Calculator spreadsheet (Version 1.0),
 * based on T.O. 1C-135-5-2 (Change 8, 1 May 96) and the -2-2 series T.O.
 * Spreadsheet cell references are given in comments so each formula can be audited.
 */
(function (root) {
  'use strict';

  // %MAC constants (B41): %MAC = (CG - 786.2) / 2.419
  var LEMAC = 786.2;
  var MAC_FACTOR = 2.419;
  var AFT_LIMIT_PCT = 37; // C41
  // Not in the spreadsheet: a non-blocking sanity check to catch typos such as 67 for 6.7.
  var DENSITY_MIN = 6.0, DENSITY_MAX = 7.2;

  // Fuel tanks: rows 8-17. maxWeight = the spreadsheet's FUEL ERROR limit (column G).
  // `x` passed to each arm curve is gallons, computed exactly as in the sheet:
  // wing tanks use (weight*2/density), body tanks use (weight/density).
  var TANKS = [
    { id: 'res1',  name: '#1 Reserve',  maxWeight: 3200,  pair: true,  arm: armReserve },   // row 8
    { id: 'main1', name: '#1 Main',     maxWeight: 15600, pair: true,  arm: armOutboardMain }, // row 9
    { id: 'main2', name: '#2 Main',     maxWeight: 16800, pair: true,  arm: armInboardMain },  // row 10
    { id: 'main3', name: '#3 Main',     maxWeight: 16800, pair: true,  arm: armInboardMain },  // row 11
    { id: 'main4', name: '#4 Main',     maxWeight: 15600, pair: true,  arm: armOutboardMain }, // row 12
    { id: 'res4',  name: '#4 Reserve',  maxWeight: 3200,  pair: true,  arm: armReserve },   // row 13
    { id: 'fwd',   name: 'Fwd Body (0,1,2,3 cell)*', maxWeight: 43000, pair: false, arm: armFwdBody }, // row 14
    { id: 'ctr',   name: 'Center Wing', maxWeight: 54000, pair: false, arm: armCenterWing }, // row 15
    { id: 'aft',   name: 'Aft Body',    maxWeight: 47300, pair: false, arm: armAftBody },    // row 16
    { id: 'upr',   name: 'Upper Deck',  maxWeight: 16100, pair: false, arm: armUpperDeck }   // row 17
  ];

  var p = Math.pow;

  // Excel and LibreOffice round to 15 significant digits before comparing two numbers,
  // so e.g. 26545.48 / 7.19 (= 3692.0000000000005 in binary floating point) counts as
  // "<= 3692". These helpers reproduce that, so branch choices match the spreadsheet exactly.
  function xl(v) { return v === 0 || !isFinite(v) ? v : Number(v.toPrecision(15)); }
  function le(a, b) { return xl(a) <= xl(b); }
  function lt(a, b) { return xl(a) < xl(b); }
  function gt(a, b) { return xl(a) > xl(b); }

  // C8 / C13
  function armReserve(x) {
    return -0.0002315 * p(x, 2) + 0.02154 * p(x, 1.5) + 9.81 * p(x, 0.5) - 0.6816 * x + 1007.68;
  }
  // C9 / C12
  function armOutboardMain(x) {
    return 0.00000000004685 * p(x, 3.4) - 0.000001002 * p(x, 2.4) + 0.00003398 * p(x, 2) - 0.0002816 * p(x, 1.6) + 878.92;
  }
  // C10 / C11
  function armInboardMain(x) {
    return -0.00000000001632 * p(x, 3.5) + 0.000000001656 * p(x, 3) - 0.000003255 * p(x, 2) + 0.1052 * p(x, 0.5) + 799.6;
  }
  // C14
  function armFwdBody(x) {
    if (le(x, 1231)) return -0.000003029 * p(x, 2.5) + 0.00018168 * p(x, 2) + -0.134 * x + 555.16;
    return -0.00000003622 * p(x, 2.5) + 0.00005623 * p(x, 1.75) - 0.02903 * x + 528.28;
  }
  // C15
  function armCenterWing(x) {
    if (le(x, 3692)) return 8.802e-18 * p(x, 5) - 0.000000885 * p(x, 2) - 3.0868 * p(x, 0.25) + 767.61;
    return -0.0000000001489 * p(x, 3) + 0.00000187 * p(x, 2) - 0.009244 * x + 753.32;
  }
  // C16
  function armAftBody(x) {
    if (le(x, 769)) return -0.00000204 * p(x, 2.5) + 0.00009122 * p(x, 2) + 0.010346 * x + 1048.02;
    if (lt(x, 5385)) return 0.00468 * p(x, 1.25) - 0.10557 * x + 0.641 * p(x, 0.75) + 1045.41;
    return -0.00000001524 * p(x, 3) + 0.00026158 * p(x, 2) - 1.4964 * x + 3948.6;
  }
  // C17
  function armUpperDeck(x) {
    return 0.000000000273 * p(x, 3) - 0.000002736 * p(x, 2) + 0.00741 * x + 1408.93;
  }

  function isBlank(v) {
    return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
  }
  /**
   * Strict number parser for typed entries. Returns null for blank, NaN for anything that
   * is not a plain decimal number. Accepts:
   *   1234   1234.5   -700   +5   .5
   *   104,835   1,234,567.5   (US thousands separators)
   *   6,7   78892,3          (decimal comma, as typed on phones set to a European region)
   * Rejects: 1e5, 0x10, Infinity, 1.234,5, 12abc, etc.
   */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (isBlank(v)) return null;
    var s = String(v).replace(/[\u2212\u2012\u2013\u2014\uFE63\uFF0D]/g, '-').replace(/[\s\u00A0\u202F]+/g, '');
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');   // 104,835
    else if (/^[+-]?\d*,\d+$/.test(s)) s = s.replace(',', '.');                // 6,7
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /**
   * input = {
   *   basicWeight, basicMoment, density,
   *   fuel: { res1: w, main1: w, ... },          // lbs; blank = 0
   *   cargo: [ { desc, weight, arm }, ... ]       // weight may be negative (removed item)
   * }
   */
  function calculate(input) {
    input = input || {};
    var errors = [];
    var warnings = [];
    var r = { tanks: [], cargo: [], errors: errors, warnings: warnings };

    var density = num(input.density);
    if (density === null) density = 6.7;            // D4 default
    if (isNaN(density) || density <= 0) {
      errors.push('Fuel density must be a number greater than 0.');
      density = NaN;
    }
    r.density = density;
    if (isFinite(density) && (density < DENSITY_MIN || density > DENSITY_MAX)) {
      warnings.push('Fuel density ' + density + ' lb/gal is outside the usual ' + DENSITY_MIN + '–' + DENSITY_MAX + ' range. Check the entry.');
    }

    var basicWeight = num(input.basicWeight);
    var basicMoment = num(input.basicMoment);
    if (basicWeight === null) errors.push('Enter the aircraft basic weight.');
    else if (isNaN(basicWeight) || basicWeight <= 0) errors.push('Basic weight must be a number greater than 0.');
    if (basicMoment === null) errors.push('Enter the aircraft basic moment.');
    else if (isNaN(basicMoment) || basicMoment <= 0) errors.push('Basic moment must be a number greater than 0.');
    r.basicWeight = basicWeight;
    r.basicMoment = basicMoment;

    // ---- Fuel (rows 8-19) ----
    var fuel = input.fuel || {};
    var fuelWeight = 0, fuelMoment = 0, fuelError = false;
    TANKS.forEach(function (t) {
      var w = num(fuel[t.id]);
      var row = { id: t.id, name: t.name, maxWeight: t.maxWeight, weight: w, arm: null, moment: null, error: null };
      if (w === null) w = 0;                       // empty cell = 0 in Excel
      if (isNaN(w) || w < 0) {
        row.error = 'Invalid weight';
        fuelError = true;
      } else if (gt(w, t.maxWeight)) {              // G8:G17
        row.error = 'FUEL ERROR (max ' + t.maxWeight.toLocaleString('en-US') + ')';
        fuelError = true;
      }
      if (!row.error && !isNaN(density)) {
        var gallons = t.pair ? (w * 2 / density) : (w / density);
        row.arm = t.arm(gallons);
        row.moment = w * row.arm / 1000;           // D8:D17
        fuelMoment += row.moment;
      }
      if (!isNaN(w)) fuelWeight += w;              // B19
      r.tanks.push(row);
    });
    if (fuelError) errors.push('FUEL ERROR: check fuel tank entries.');
    r.fuelWeight = fuelWeight;
    r.fuelMoment = fuelError ? null : fuelMoment;  // D19

    // ---- Cargo (rows 22-37) ----
    var cargoWeight = 0, cargoMoment = 0, cargoError = false;
    (input.cargo || []).forEach(function (c, i) {
      var w = num(c.weight), a = num(c.arm);
      var row = { desc: c.desc || '', weight: w, arm: a, moment: null, error: null };
      if ((w === null || w === 0) && a === null) { r.cargo.push(row); return; }   // unused row
      if (w === null || a === null) row.error = 'Needs weight and arm';
      else if (isNaN(w)) row.error = 'Invalid weight';
      else if (isNaN(a)) row.error = 'Invalid arm';
      else if (a < 0) row.error = 'Arm cannot be negative (put minus sign on weight)';
      if (row.error) {
        cargoError = true;
      } else {
        row.moment = w * a / 1000;                 // D22:D36
        cargoWeight += w;
        cargoMoment += row.moment;
      }
      r.cargo.push(row);
    });
    if (cargoError) errors.push('CARGO ERROR: check cargo entries.');
    r.cargoWeight = cargoWeight;                   // B37
    r.cargoMoment = cargoError ? null : cargoMoment; // D37

    // ---- Adjusted weight / moment, CG, %MAC (rows 39-41) ----
    r.adjustedWeight = (basicWeight || 0) + fuelWeight + cargoWeight;   // B39
    r.adjustedMoment = null; r.cgArm = null; r.percentMAC = null; r.limitMessage = null; r.exceedsAft = false;
    if (errors.length === 0) {
      r.adjustedMoment = basicMoment + fuelMoment + cargoMoment;        // D39
      if (r.adjustedWeight <= 0) {
        errors.push('Adjusted weight must be greater than 0.');
      } else {
        r.cgArm = r.adjustedMoment * 1000 / r.adjustedWeight;           // C39
        r.percentMAC = (r.cgArm - LEMAC) / MAC_FACTOR;                  // B41
        r.exceedsAft = gt(r.percentMAC, AFT_LIMIT_PCT);                 // C41
        r.limitMessage = r.exceedsAft ? 'EXCEEDS AFT C.G. LIMIT' : 'USE T.O. LIMITS';
      }
    }
    r.ok = errors.length === 0;
    return r;
  }

  var api = { calculate: calculate, parseNumber: num, TANKS: TANKS, LEMAC: LEMAC, MAC_FACTOR: MAC_FACTOR, AFT_LIMIT_PCT: AFT_LIMIT_PCT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CGKC = api;
})(this);
