// End-to-end tests of the CGKC screen in a real browser engine.
// Needs Playwright (npm i -D playwright) and Python 3. Run: node test/e2e.js [outputDir]
// Serves www/ on localhost, then checks every device size in light + dark mode and all features.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { calculate } = require('../www/calc.js');

const OUT = process.argv[2] || path.join(__dirname, '..', 'e2e-output');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 8766, URL = `http://localhost:${PORT}/`;
const LOAD = {
  tail: '58-0100', preparedBy: 'Test Tech', basicWeight: '104,835', basicMoment: '78892.3', density: '6.5',
  fuel: { res1: 257, main1: 12703, main2: 552, main3: 0, main4: 0, res4: 3200, fwd: 541, ctr: 20081, aft: 47300, upr: 16100 },
  cargo: [{ desc: 'Pallet 1', weight: 5961, arm: 557.2 }, { desc: 'Pallet 2', weight: 3910, arm: 937.4 },
          { desc: '#3 engine', weight: 5589, arm: 840, remove: true }]
};
const EXPECT = calculate({ ...LOAD, cargo: LOAD.cargo.map(c => ({ weight: c.remove ? -c.weight : c.weight, arm: c.arm })) });
let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; };

async function fill(pg, load) {
  for (const k of ['tail', 'preparedBy', 'basicWeight', 'basicMoment', 'density']) await pg.fill('#' + k, String(load[k]));
  const inputs = await pg.$$('#fuelList .tank input');
  const ids = Object.keys(load.fuel);
  for (let i = 0; i < ids.length; i++) await inputs[i].fill(String(load.fuel[ids[i]]));
  for (let j = 0; j < load.cargo.length; j++) {
    if (j > 0) await pg.click('#addCargo');
    const row = (await pg.$$('.cargo'))[j];
    const c = load.cargo[j];
    await (await row.$('.desc')).fill(c.desc);
    await (await row.$('.w')).fill(String(c.weight));
    await (await row.$('.a')).fill(String(c.arm));
    if (c.remove) await (await row.$('button[data-sign="-1"]')).click();
  }
  await pg.waitForTimeout(600);
}
const text = (pg, sel) => pg.textContent(sel).then(t => t.trim());

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '-d', path.join(__dirname, '..', 'www')], { stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch();
  try {
    // ---------- A. Every device, light + dark ----------
    const DEVICES = ['iPhone SE', 'iPhone 15 Pro Max', 'Pixel 7', 'Galaxy S9+', 'iPad Mini', 'Desktop Chrome'];
    for (const dev of DEVICES) {
      for (const scheme of ['light', 'dark']) {
        const ctx = await browser.newContext({ ...devices[dev], colorScheme: scheme });
        const pg = await ctx.newPage();
        const errs = [];
        pg.on('pageerror', e => errs.push(e.message));
        pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
        await pg.goto(URL);
        ok(await pg.getAttribute('html', 'data-theme') === scheme, `${dev} ${scheme}: follows system theme`);
        ok(await pg.isVisible('.disclaimer'), `${dev}: disclaimer visible`);
        ok((await text(pg, '.disclaimer')).includes('sole responsibility of the user'), `${dev}: disclaimer text`);
        await fill(pg, LOAD);
        ok(await text(pg, '#pctMac') === EXPECT.percentMAC.toFixed(1), `${dev}: %MAC ${await text(pg, '#pctMac')} vs ${EXPECT.percentMAC.toFixed(1)}`);
        ok(await text(pg, '#limitMsg') === EXPECT.limitMessage, `${dev}: limit message`);
        const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        ok(overflow <= 0, `${dev} ${scheme}: no sideways scrolling (overflow ${overflow}px)`);
        const small = await pg.evaluate(() => [...document.querySelectorAll('input')].filter(i => parseFloat(getComputedStyle(i).fontSize) < 16).length);
        ok(small === 0, `${dev}: all inputs >= 16px (no iPhone zoom)`);
        const tiny = await pg.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && (b.offsetHeight < 30 || b.offsetWidth < 30)).map(b => b.textContent.trim() || b.className));
        ok(tiny.length === 0, `${dev}: buttons big enough to tap: ${tiny}`);
        // text overlap check: no table value spills out of its cell
        const clipped = await pg.evaluate(() => [...document.querySelectorAll('.tvals span, .m b, .total b, .chip, .stats dd, .status, #dockMsg')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).length);
        ok(clipped === 0, `${dev}: no clipped numbers`);
        await pg.evaluate(() => window.scrollTo(0, 0));
        await pg.screenshot({ path: path.join(OUT, `${dev.replace(/ /g, '_')}_${scheme}.png`) });
        ok(errs.length === 0, `${dev} ${scheme}: no errors ${errs}`);
        await ctx.close();
      }
    }

    // ---------- B. Features and edge cases (iPhone) ----------
    const ctx = await browser.newContext({ ...devices['iPhone 13'], acceptDownloads: true });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', d => d.accept());
    await pg.goto(URL);
    // inputs open numeric keypads
    ok((await pg.$$eval('#fuelList input, #basicWeight, #basicMoment, #density, .cargo .w, .cargo .a', els => els.every(e => e.inputMode === 'decimal'))), 'numeric keypads');
    // PDF disabled until valid
    ok(await pg.isDisabled('#dockPdf') && await pg.isDisabled('#pdfBtn'), 'PDF disabled when empty');
    await fill(pg, LOAD);
    ok(!(await pg.isDisabled('#dockPdf')), 'PDF enabled when valid');
    // decimal comma
    await pg.fill('#density', '6,5'); await pg.waitForTimeout(500);
    ok(await text(pg, '#pctMac') === EXPECT.percentMAC.toFixed(1), 'decimal comma density 6,5 == 6.5');
    // exponent / junk rejected
    await pg.fill('#basicWeight', '1e5'); await pg.waitForTimeout(300);
    ok((await text(pg, '#errors')).includes('Basic weight must be a number') && await pg.isDisabled('#dockPdf'), '1e5 rejected');
    await pg.fill('#basicWeight', '104835');
    // density typo warning, non-blocking
    await pg.fill('#density', '65'); await pg.waitForTimeout(300);
    ok((await text(pg, '#errors')).includes('outside the usual') && !(await pg.isDisabled('#dockPdf')), 'density warning shown, PDF still allowed');
    await pg.fill('#density', '6.5');
    // fuel over max
    const tanks = await pg.$$('#fuelList .tank input');
    await tanks[0].fill('3201'); await pg.waitForTimeout(300);
    ok(await tanks[0].evaluate(e => e.classList.contains('bad')), 'over-max tank turns red');
    ok(await text(pg, '#chipFuel') === 'Fuel error' && (await pg.getAttribute('#dock', 'class')).includes('bad'), 'fuel error chip + red dock');
    ok(await text(pg, '#pctMac') === '–', 'no %MAC shown during FUEL ERROR');
    await tanks[0].fill('257'); await pg.waitForTimeout(300);
    // cargo behaviours
    await pg.click('#addCargo');
    let rows = await pg.$$('.cargo');
    const last = rows[rows.length - 1];
    await (await last.$('.w')).type('-500');
    ok(await last.evaluate(e => e.dataset.sign) === '-1' && await (await last.$('.w')).inputValue() === '500', 'typing minus switches to Remove');
    await pg.waitForTimeout(200);
    ok((await text(pg, '#errors')).includes('CARGO ERROR'), 'weight without arm = CARGO ERROR');
    await (await last.$('.w')).fill('0'); await pg.waitForTimeout(200);
    ok(!(await text(pg, '#errors')).includes('CARGO ERROR'), 'weight 0 without arm = unused row');
    await (await last.$('.del')).click(); await pg.waitForTimeout(400);
    ok((await pg.$$('.cargo')).length === rows.length - 1, 'delete cargo row');
    ok(await text(pg, '#pctMac') === EXPECT.percentMAC.toFixed(1), 'result restored after edits');
    // section collapse persists
    await pg.click('.card[data-sec="fuel"] .sec-head');
    await pg.reload(); await pg.waitForTimeout(500);
    ok(await pg.$eval('.card[data-sec="fuel"]', e => e.classList.contains('closed')), 'collapsed section remembered');
    ok(await text(pg, '#pctMac') === EXPECT.percentMAC.toFixed(1) && await pg.inputValue('#tail') === '58-0100', 'entries remembered after reload');
    await pg.click('.card[data-sec="fuel"] .sec-head');
    // theme toggle + persistence
    await pg.click('#themeBtn'); const t1 = await pg.getAttribute('html', 'data-theme');
    await pg.reload(); ok(await pg.getAttribute('html', 'data-theme') === t1, 'theme choice remembered');
    await pg.click('#themeSeg button[data-v="system"]');
    ok(await pg.evaluate(() => localStorage.getItem('cgkc.theme')) === 'system', 'appearance: system');
    // PDF (web): big cargo list with odd characters -> multi-page
    await pg.click('#addCargo');
    for (let i = 0; i < 35; i++) {
      if (i) await pg.click('#addCargo');
      const r = (await pg.$$('.cargo')).pop();
      await (await r.$('.desc')).fill(i === 0 ? 'Émoji 😀 test – “quotes” Ωmega 中文' : `Item ${i} with a rather long description to check wrapping in the table`);
      await (await r.$('.w')).fill(String(100 + i));
      await (await r.$('.a')).fill(String(600 + i));
    }
    await pg.waitForTimeout(500);
    ok(await text(pg, '#chipCargo') === '38 items · ' + (await text(pg, '#cargoWt')) + ' lb', 'cargo chip count');
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#pdfBtn')]);
    const pdfPath = path.join(OUT, 'report_big.pdf');
    await dl.saveAs(pdfPath);
    ok(/^CGKC_58-0100_\d{8}_\d{4}\.pdf$/.test(dl.suggestedFilename()), 'PDF filename');
    const finalMac = await text(pg, '#pctMac');
    // corrupted storage must not break the app
    await pg.evaluate(() => { localStorage.setItem('cgkc.v1', '{not json'); localStorage.setItem('cgkc.sections', 'null'); });
    await pg.reload(); await pg.waitForTimeout(300);
    ok(await pg.inputValue('#density') === '6.7' && (await pg.$$('.cargo')).length === 1, 'corrupted storage -> clean start');
    // clear
    await fill(pg, LOAD);
    await pg.click('#clearBtn'); await pg.waitForTimeout(300);
    ok(await pg.inputValue('#basicWeight') === '' && await text(pg, '#pctMac') === '–', 'clear all');
    ok(errs.length === 0, 'no errors in feature run: ' + errs);
    await ctx.close();

    // ---------- C. Native app (APK / iOS) code path with stand-in plugins ----------
    const nctx = await browser.newContext({ ...devices['Pixel 7'] });
    await nctx.addInitScript(() => {
      window.__calls = [];
      window.Capacitor = { isNativePlatform: () => true, Plugins: {
        Filesystem: { writeFile: async o => { __calls.push(['write', o.path, o.directory, o.data.slice(0, 5)]); return { uri: 'file:///data/user/0/com.cgkc.app/cache/' + o.path }; } },
        Share: { share: async o => { __calls.push(['share', o]); } },
        StatusBar: { setStyle: o => __calls.push(['style', o.style]), setBackgroundColor: o => __calls.push(['bg', o.color]) } } };
    });
    const np = await nctx.newPage();
    const nerrs = []; np.on('pageerror', e => nerrs.push(e.message));
    await np.goto(URL);
    ok(!(await np.isVisible('#install')), 'native: no install banner');
    await fill(np, LOAD);
    await np.click('#dockPdf'); await np.waitForTimeout(600);
    const calls = await np.evaluate(() => __calls);
    const w = calls.find(c => c[0] === 'write'), s = calls.find(c => c[0] === 'share');
    ok(w && w[2] === 'CACHE' && w[3] === 'JVBER', 'native: PDF written to cache');
    ok(s && Array.isArray(s[1].files) && s[1].files[0].endsWith('.pdf') && !s[1].text && !s[1].url, 'native: share sends the file only');
    ok(calls.some(c => c[0] === 'style'), 'native: status bar themed');
    ok(nerrs.length === 0, 'native: no errors ' + nerrs);
    await nctx.close();

    // ---------- D. Offline (service worker) ----------
    const octx = await browser.newContext({ ...devices['iPhone 13'] });
    const op = await octx.newPage();
    await op.goto(URL);
    await op.evaluate(() => navigator.serviceWorker.ready);
    await op.waitForTimeout(800);
    await octx.setOffline(true);
    await op.reload();
    await fill(op, LOAD);
    ok(await text(op, '#pctMac') === EXPECT.percentMAC.toFixed(1), 'offline: app loads and calculates');
    ok(await op.evaluate(() => !!(window.jspdf && window.autoTable)), 'offline: PDF library available');
    await octx.close();

    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ passed, expectMac: EXPECT.percentMAC, finalMac }));
    console.log(`OK: ${passed} end-to-end checks passed. Screenshots and PDF in ${OUT}`);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
