(function () {
  'use strict';
  var APP_VERSION = '1.1.0';
  var KEY = 'cgkc.v1', THEME_KEY = 'cgkc.theme', SEC_KEY = 'cgkc.sections';
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n, d) {
    return n === null || n === undefined || !isFinite(n) ? '–'
      : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  var Cap = window.Capacitor;
  var isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  var plugin = function (name) { return isNative && Cap.Plugins ? Cap.Plugins[name] : null; };
  var lastResult = null;

  // ---------- Theme ----------
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function themePref() { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; } }
  function applyTheme() {
    var p = themePref();
    var dark = p === 'dark' || (p === 'system' && mq && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', bg);
    document.querySelectorAll('#themeSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === p); });
    var sb = plugin('StatusBar');
    if (sb) {
      try { sb.setStyle({ style: dark ? 'DARK' : 'LIGHT' }); } catch (e) {}
      try { sb.setBackgroundColor({ color: bg }); } catch (e) {}
    }
  }
  function setTheme(p) { try { localStorage.setItem(THEME_KEY, p); } catch (e) {} applyTheme(); }
  $('themeBtn').addEventListener('click', function () {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
  document.querySelectorAll('#themeSeg button').forEach(function (b) {
    b.addEventListener('click', function () { setTheme(b.dataset.v); });
  });
  if (mq) (mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme));

  // ---------- Collapsible sections ----------
  var closed = {};
  try { closed = JSON.parse(localStorage.getItem(SEC_KEY)) || {}; } catch (e) {}
  document.querySelectorAll('.card[data-sec]').forEach(function (card) {
    var k = card.dataset.sec;
    if (closed[k]) card.classList.add('closed');
    card.querySelector('.sec-head').addEventListener('click', function () {
      card.classList.toggle('closed');
      closed[k] = card.classList.contains('closed');
      try { localStorage.setItem(SEC_KEY, JSON.stringify(closed)); } catch (e) {}
    });
  });

  // ---------- Fuel rows ----------
  var fuelInputs = {};
  var fuelTpl = $('fuelRow');
  CGKC.TANKS.forEach(function (t) {
    var el = fuelTpl.content.firstElementChild.cloneNode(true);
    el.querySelector('.tname b').textContent = t.name.replace('*', '');
    el.querySelector('.tname small').textContent = 'max ' + t.maxWeight.toLocaleString('en-US') + ' lb';
    el.querySelector('input').setAttribute('aria-label', t.name + ' weight');
    $('fuelList').appendChild(el);
    fuelInputs[t.id] = { el: el, input: el.querySelector('input'), arm: el.querySelector('.arm'), mom: el.querySelector('.mom'),
      bar: el.querySelector('.bar i'), err: el.querySelector('.err'), max: t.maxWeight };
  });

  // ---------- Cargo rows ----------
  var cargoList = $('cargoList');
  var cargoTpl = $('cargoRow');
  function setSign(el, s) {
    el.dataset.sign = s;
    el.querySelectorAll('.sign button').forEach(function (b) { b.classList.toggle('on', +b.dataset.sign === s); });
  }
  function addCargo(data) {
    data = data || {};
    var el = cargoTpl.content.firstElementChild.cloneNode(true);
    el.querySelector('.desc').value = data.desc || '';
    el.querySelector('.w').value = data.weight || '';
    el.querySelector('.a').value = data.arm || '';
    setSign(el, data.sign === -1 ? -1 : 1);
    el.querySelectorAll('.sign button').forEach(function (b) {
      b.addEventListener('click', function () { setSign(el, +b.dataset.sign); update(); });
    });
    el.querySelector('.del').addEventListener('click', function () {
      el.classList.add('leaving');
      setTimeout(function () { el.remove(); update(); }, 230);
    });
    // Typing a minus sign in the weight switches the item to "Remove".
    el.querySelector('.w').addEventListener('input', function (e) {
      if (/^\s*-/.test(e.target.value)) { e.target.value = e.target.value.replace('-', ''); setSign(el, -1); }
    });
    cargoList.appendChild(el);
    return el;
  }
  function cargoState() {
    return Array.prototype.map.call(cargoList.querySelectorAll('.cargo:not(.leaving)'), function (el) {
      return { el: el, desc: el.querySelector('.desc').value, weight: el.querySelector('.w').value,
               arm: el.querySelector('.a').value, sign: +el.dataset.sign };
    });
  }

  // ---------- Persistence ----------
  function readState() {
    var fuel = {};
    Object.keys(fuelInputs).forEach(function (id) { fuel[id] = fuelInputs[id].input.value; });
    return {
      tail: $('tail').value, preparedBy: $('preparedBy').value, basicWeight: $('basicWeight').value,
      basicMoment: $('basicMoment').value, density: $('density').value, fuel: fuel,
      cargo: cargoState().map(function (c) { return { desc: c.desc, weight: c.weight, arm: c.arm, sign: c.sign }; })
    };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(readState())); } catch (e) {} }
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    s = s || {};
    $('tail').value = s.tail || '';
    $('preparedBy').value = s.preparedBy || '';
    $('basicWeight').value = s.basicWeight || '';
    $('basicMoment').value = s.basicMoment || '';
    $('density').value = s.density || '6.7';
    Object.keys(fuelInputs).forEach(function (id) { fuelInputs[id].input.value = (s.fuel && s.fuel[id]) || ''; });
    cargoList.innerHTML = '';
    (s.cargo && s.cargo.length ? s.cargo : [{}]).forEach(addCargo);
  }

  // ---------- Animated numbers ----------
  var tweens = {};
  function animateNum(id, to, d) {
    var el = $(id);
    if (to === null || !isFinite(to)) { cancelAnimationFrame(tweens[id] && tweens[id].raf); tweens[id] = null; el.textContent = '–'; return; }
    var from = tweens[id] ? tweens[id].val : to;
    var t0 = performance.now(), dur = 450;
    cancelAnimationFrame(tweens[id] && tweens[id].raf);
    var st = tweens[id] = { val: from, raf: 0 };
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      st.val = from + (to - from) * e;
      el.textContent = fmt(st.val, d);
      if (k < 1) st.raf = requestAnimationFrame(step); else st.val = to;
    })(t0);
  }

  // ---------- Recalculate ----------
  function signed(c) {
    var w = c.weight.replace(/,/g, '').trim();
    if (w === '') return '';
    return c.sign === -1 ? '-' + w : w;
  }
  function buildInput(st, cargo) {
    return {
      basicWeight: st.basicWeight, basicMoment: st.basicMoment, density: st.density, fuel: st.fuel,
      cargo: cargo.map(function (c) { return { desc: c.desc.trim(), weight: signed(c), arm: c.arm }; })
    };
  }
  var prevMsg = null;
  function update() {
    var st = readState();
    var cargo = cargoState();
    var input = buildInput(st, cargo);
    var r = CGKC.calculate(input);
    lastResult = { st: st, input: input, r: r };

    // fuel rows
    var fuelErr = false;
    r.tanks.forEach(function (t) {
      var f = fuelInputs[t.id];
      f.arm.textContent = fmt(t.arm, 1);
      f.mom.textContent = fmt(t.moment, 1);
      f.err.textContent = t.error || '';
      f.input.classList.toggle('bad', !!t.error);
      var pct = t.weight > 0 ? Math.min(100, t.weight / f.max * 100) : 0;
      f.bar.style.width = pct + '%';
      f.bar.classList.toggle('over', !!t.error);
      f.bar.classList.toggle('full', !t.error && pct >= 99.99);
      if (t.error) fuelErr = true;
    });
    $('fuelWt').textContent = fmt(r.fuelWeight, 0);
    $('fuelMom').textContent = r.fuelMoment === null ? 'ERROR' : fmt(r.fuelMoment, 1);

    var cargoErr = false, cargoCount = 0;
    r.cargo.forEach(function (c, i) {
      var el = cargo[i].el;
      el.querySelector('.m b').textContent = fmt(c.moment, 1);
      el.querySelector('.rowerr').textContent = c.error || '';
      if (c.error) cargoErr = true;
      if (c.moment !== null) cargoCount++;
    });
    $('cargoWt').textContent = fmt(r.cargoWeight, 0);
    $('cargoMom').textContent = r.cargoMoment === null ? 'ERROR' : fmt(r.cargoMoment, 1);

    // section chips
    var chip = function (id, text, bad) { var c = $(id); c.textContent = text; c.classList.toggle('bad', !!bad); };
    var bw = parseFloat(String(st.basicWeight).replace(/,/g, ''));
    chip('chipAircraft', (st.tail ? st.tail + ' · ' : '') + (isFinite(bw) ? fmt(bw, 0) + ' lb' : 'Not set'), !isFinite(bw));
    chip('chipFuel', fuelErr ? 'Fuel error' : fmt(r.fuelWeight, 0) + ' lb', fuelErr);
    chip('chipCargo', cargoErr ? 'Cargo error' : (cargoCount ? cargoCount + ' item' + (cargoCount > 1 ? 's' : '') + ' · ' + fmt(r.cargoWeight, 0) + ' lb' : 'None'), cargoErr);
    chip('chipReport', r.ok ? 'Ready' : 'Complete entries first', false);

    // hero
    animateNum('pctMac', r.percentMAC, 1);
    animateNum('cgArm', r.cgArm, 1);
    animateNum('adjWt', r.ok ? r.adjustedWeight : null, 0);
    animateNum('adjMom', r.adjustedMoment, 1);
    var msg = r.ok ? r.limitMessage : (r.errors.length ? 'Check entries' : '');
    $('limitMsg').textContent = msg;
    $('hero').classList.toggle('bad', r.exceedsAft);
    var marker = $('marker');
    marker.classList.toggle('on', r.percentMAC !== null);
    if (r.percentMAC !== null) marker.style.left = Math.max(0, Math.min(50, r.percentMAC)) / 50 * 100 + '%';
    var errs = $('errors');
    errs.innerHTML = '';
    r.errors.forEach(function (e) { var li = document.createElement('li'); li.textContent = e; errs.appendChild(li); });
    r.warnings.forEach(function (w) { var li = document.createElement('li'); li.className = 'warn'; li.textContent = '⚠ ' + w; errs.appendChild(li); });

    // dock
    $('dockMac').textContent = r.percentMAC === null ? '–' : fmt(r.percentMAC, 1) + '%';
    $('dockMsg').textContent = r.ok ? (r.exceedsAft ? 'EXCEEDS AFT LIMIT' : 'USE T.O. LIMITS') : (r.errors[0] || '');
    $('dock').classList.toggle('ok', r.ok && !r.exceedsAft);
    $('dock').classList.toggle('bad', r.exceedsAft || fuelErr || cargoErr);
    $('pdfBtn').disabled = !r.ok; $('dockPdf').disabled = !r.ok;
    if (msg !== prevMsg && prevMsg !== null) { $('limitMsg').classList.remove('bump'); void $('limitMsg').offsetWidth; $('limitMsg').classList.add('bump'); }
    prevMsg = msg;
    save();
  }

  // ---------- Toast ----------
  var toastTimer;
  function toast(text) {
    var t = $('toast'); t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  // ---------- PDF ----------
  var busy = false;
  function exportPdf() {
    if (busy) return;
    var L = lastResult;
    if (!L || !L.r.ok) { toast('Complete the entries before saving the report'); $('hero').scrollIntoView({ behavior: 'smooth' }); return; }
    busy = true;
    var meta = { tail: L.st.tail.trim(), preparedBy: L.st.preparedBy.trim(), date: new Date() };
    var name = CGKCPdf.fileName(meta);
    var finish = function () { busy = false; };
    try {
      var doc = CGKCPdf.build(meta, L.input, L.r);
      var fs = plugin('Filesystem'), share = plugin('Share');
      if (fs && share) {
        var b64 = doc.output('datauristring').split(',')[1];
        fs.writeFile({ path: name, data: b64, directory: 'CACHE' })
          .then(function (res) {
            // Share the file only (no text), so every target app receives the PDF itself.
            return share.share({ title: name, files: [res.uri], dialogTitle: 'Save or share PDF' });
          })
          .then(function () { toast('Report ready: ' + name); })
          .catch(function (e) { if (!/cancel/i.test(String(e && e.message))) toast('Could not save PDF: ' + (e && e.message || e)); })
          .then(finish);
      } else {
        // Web version. On phones use the share sheet (Save to Files, Drive, Mail, Print...).
        // A plain download is unreliable in an iPhone home-screen app.
        var blob = doc.output('blob');
        var file = null;
        try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
        var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
        if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: name })
            .then(function () { toast('Report ready: ' + name); })
            .catch(function (e) {
              if (e && e.name === 'AbortError') return;
              doc.save(name); toast('Saved ' + name);
            })
            .then(finish);
        } else {
          doc.save(name);
          toast('Saved ' + name);
          finish();
        }
      }
    } catch (e) {
      toast('Could not create PDF: ' + e.message);
      finish();
    }
  }
  $('pdfBtn').addEventListener('click', exportPdf);
  $('dockPdf').addEventListener('click', exportPdf);

  // ---------- Wiring ----------
  document.addEventListener('input', update);
  $('addCargo').addEventListener('click', function () { addCargo().querySelector('.w').focus(); update(); });
  $('clearBtn').addEventListener('click', function () {
    if (!confirm('Clear all entries?')) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    load(); update(); toast('Entries cleared');
  });
  $('dockRes').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  var top = document.querySelector('.top');
  window.addEventListener('scroll', function () { top.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  // ---------- Web app: offline support + install prompt ----------
  if (!isNative && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  (function installPrompt() {
    if (isNative) return;
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    var dismissed = false; try { dismissed = localStorage.getItem('cgkc.installDismissed') === '1'; } catch (e) {}
    if (standalone || dismissed) return;
    var box = $('install'), how = $('installHow'), btn = $('installBtn');
    var ua = navigator.userAgent || '';
    var iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var shareIcon = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
    if (iOS) {
      var safari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|LinkedInApp|Line\/|Snapchat|MicroMessenger/.test(ua);
      how.innerHTML = safari
        ? 'Tap ' + shareIcon + ' <b>Share</b>, then <b>Add to Home Screen</b>. Works offline afterwards.'
        : 'Open this page in <b>Safari</b>, tap ' + shareIcon + ' <b>Share</b>, then <b>Add to Home Screen</b>.';
      box.hidden = false;
    }
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); deferred = e;
      how.textContent = 'Adds CGKC to your home screen and works offline.';
      btn.hidden = false; box.hidden = false;
    });
    btn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; box.hidden = true; });
    });
    window.addEventListener('appinstalled', function () { box.hidden = true; toast('CGKC installed'); });
    $('installClose').addEventListener('click', function () {
      box.hidden = true; try { localStorage.setItem('cgkc.installDismissed', '1'); } catch (e) {}
    });
  })();

  $('appVersion').textContent = APP_VERSION;
  applyTheme();
  load();
  update();
})();
