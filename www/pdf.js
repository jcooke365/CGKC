/*
 * CGKC PDF report. Builds a one/two page, easy-to-read CG computation sheet
 * from the inputs and the result of CGKC.calculate().
 */
(function (root) {
  'use strict';

  var NAVY = [15, 39, 71], BLUE = [37, 99, 235], INK = [20, 32, 46], MUTE = [100, 116, 139],
      LINE = [226, 232, 240], SOFT = [244, 247, 251], GREEN = [22, 128, 61], RED = [200, 37, 27],
      GREEN_BG = [229, 246, 236], RED_BG = [253, 232, 230];

  var DISCLAIMER = 'UNOFFICIAL - QUICK REFERENCE ONLY. CGKC is not an official tool, technical order or approved weight and balance source. ' +
    'Verify every result against the current T.O.s. Any decision made while using this app is the sole responsibility of the user, not the app\'s creator.';

  // The built-in PDF font (Helvetica, WinAnsi) can only draw Latin characters. Anything else
  // (emoji, other scripts) would print as garbage, so it is replaced with "?".
  var WINANSI_EXTRA = '\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178';
  function clean(str) {
    return Array.from(String(str == null ? '' : str)).map(function (ch) {
      var c = ch.codePointAt(0);
      if (c === 9 || c === 10) return ' ';
      if ((c >= 32 && c < 127) || (c >= 160 && c <= 255) || WINANSI_EXTRA.indexOf(ch) >= 0) return ch;
      if (c === 0x2212) return '-';
      return '?';
    }).join('').trim();
  }

  function f(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '-';
    return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /**
   * meta   = { tail, preparedBy, density, date (Date) }
   * input  = object given to CGKC.calculate (basicWeight, basicMoment, fuel, cargo[] with desc)
   * r      = result of CGKC.calculate(input)
   */
  function build(meta, input, r) {
    var jsPDF = root.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'pt', format: 'letter' });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var M = 40, CW = W - 2 * M;
    var date = meta.date || new Date();
    var dateStr = date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) +
      '  ' + date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    var bad = r.exceedsAft;

    // ---- Header band ----
    doc.setFillColor.apply(doc, NAVY); doc.rect(0, 0, W, 74, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(24); doc.text('CGKC', M, 40);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
    doc.text('KC-135 Weight & Balance  |  Center of Gravity Computation', M, 58);
    doc.setFontSize(9); doc.text('Generated ' + dateStr, W - M, 40, { align: 'right' });

    // ---- Info strip ----
    var y = 94;
    var info = [
      ['TAIL NUMBER', clean(meta.tail) || '-'],
      ['PREPARED BY', clean(meta.preparedBy) || '-'],
      ['FUEL DENSITY', f(r.density, 2) + ' lb/gal'],
      ['DATE', date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })]
    ];
    var colW = CW / info.length;
    info.forEach(function (it, i) {
      var x = M + i * colW;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor.apply(doc, MUTE); doc.text(it[0], x, y);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor.apply(doc, INK);
      doc.text(doc.splitTextToSize(String(it[1]), colW - 8)[0], x, y + 16);
    });
    y += 30;

    // ---- Disclaimer ----
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    var dLines = doc.splitTextToSize(DISCLAIMER.replace(/^UNOFFICIAL - QUICK REFERENCE ONLY\. /, ''), CW - 24);
    var dH = 12 + 11 + dLines.length * 10 + 4;
    doc.setFillColor(255, 247, 224); doc.setDrawColor(243, 212, 138); doc.setLineWidth(0.8);
    doc.roundedRect(M, y, CW, dH, 5, 5, 'FD');
    doc.setTextColor(120, 70, 5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text('UNOFFICIAL - QUICK REFERENCE ONLY', M + 12, y + 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(dLines, M + 12, y + 25);
    y += dH + 12;

    // ---- Result box ----
    var boxH = 118;
    doc.setFillColor.apply(doc, bad ? RED_BG : GREEN_BG);
    doc.setDrawColor.apply(doc, bad ? RED : GREEN); doc.setLineWidth(1);
    doc.roundedRect(M, y, CW, boxH, 8, 8, 'FD');
    var accent = bad ? RED : GREEN;
    doc.setTextColor.apply(doc, MUTE); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text('AIRCRAFT C.G. AS % OF MAC', M + 18, y + 24);
    doc.setTextColor.apply(doc, accent); doc.setFont('helvetica', 'bold'); doc.setFontSize(40);
    doc.text(f(r.percentMAC, 1) + '%', M + 18, y + 66);
    doc.setFontSize(12); doc.text(r.limitMessage || '', M + 18, y + 86);

    // key figures on right
    var kx = M + CW * 0.52, kw = CW * 0.48 - 18;
    [['C.G. arm', f(r.cgArm, 1) + ' in'], ['Adjusted weight', f(r.adjustedWeight, 0) + ' lb'], ['Adjusted moment', f(r.adjustedMoment, 1)]]
      .forEach(function (k, i) {
        var ky = y + 26 + i * 22;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor.apply(doc, MUTE); doc.text(k[0], kx, ky);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor.apply(doc, INK); doc.text(k[1], kx + kw, ky, { align: 'right' });
      });

    // gauge 0..50 %MAC with aft limit at 37
    var gx = M + 18, gy = y + boxH - 18, gw = CW - 36, gh = 6, gmax = 50;
    var px = function (v) { return gx + Math.max(0, Math.min(gmax, v)) / gmax * gw; };
    doc.setFillColor(255, 255, 255); doc.roundedRect(gx, gy, gw, gh, 3, 3, 'F');
    doc.setFillColor(248, 180, 175); doc.rect(px(37), gy, px(gmax) - px(37), gh, 'F');
    doc.setDrawColor.apply(doc, RED); doc.setLineWidth(1); doc.line(px(37), gy - 4, px(37), gy + gh + 2);
    doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor.apply(doc, MUTE);
    [0, 10, 20, 30, 40, 50].forEach(function (t) { doc.text(String(t), px(t), gy + gh + 9, { align: 'center' }); });
    doc.setTextColor.apply(doc, RED); doc.text('AFT LIMIT 37%', px(37), gy - 6, { align: 'center' });
    if (r.percentMAC !== null) {
      var mx = px(r.percentMAC);
      doc.setFillColor.apply(doc, accent); doc.circle(mx, gy + gh / 2, 5.5, 'F');
      doc.setFillColor(255, 255, 255); doc.circle(mx, gy + gh / 2, 2, 'F');
    }
    y += boxH + 22;

    // ---- Tables ----
    var head = { fillColor: NAVY, textColor: 255, fontStyle: 'bold', fontSize: 9 };
    var foot = { fillColor: SOFT, textColor: INK, fontStyle: 'bold', fontSize: 9.5 };
    var table = function (title, opts) {
      if (y > H - 120) { doc.addPage(); y = 50; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor.apply(doc, NAVY); doc.text(title, M, y);
      opts.startY = y + 6;
      opts.margin = { left: M, right: M, bottom: 50 };
      opts.theme = 'grid';
      opts.headStyles = head; opts.footStyles = foot;
      opts.styles = { fontSize: 9.5, cellPadding: 4, lineColor: LINE, lineWidth: 0.5, textColor: INK };
      opts.alternateRowStyles = { fillColor: [250, 251, 253] };
      opts.showFoot = 'lastPage';
      root.autoTable(doc, opts);
      y = doc.lastAutoTable.finalY + 22;
    };
    var right = { halign: 'right' };

    // 1. Basic aircraft
    table('1.  Basic Aircraft', {
      head: [['Item', 'Weight (lb)', 'Moment (/1000)']],
      body: [['Basic weight / basic moment', f(r.basicWeight, 0), f(r.basicMoment, 1)]],
      columnStyles: { 1: right, 2: right }
    });

    // 2. Fuel
    var fuelBody = r.tanks.map(function (t) {
      var w = t.weight === null ? 0 : t.weight;
      return [t.name.replace('*', ''), f(w, 0), f(t.maxWeight, 0), f(t.arm, 1), f(t.moment, 1)];
    });
    table('2.  Fuel Load', {
      head: [['Tank', 'Weight (lb)', 'Max (lb)', 'Arm (in)', 'Moment (/1000)']],
      body: fuelBody,
      foot: [['Total fuel', f(r.fuelWeight, 0), '', '', f(r.fuelMoment, 1)]],
      columnStyles: { 1: right, 2: { halign: 'right', textColor: MUTE }, 3: right, 4: right },
      didParseCell: function (d) { if (d.section === 'foot' && d.column.index > 0) d.cell.styles.halign = 'right'; }
    });

    // 3. Cargo
    var cargoRows = r.cargo.filter(function (c) { return c.moment !== null; });
    var cargoBody = cargoRows.length ? cargoRows.map(function (c, i) {
      return [clean(c.desc) || ('Item ' + (i + 1)), c.weight < 0 ? 'Removed' : 'Added', f(c.weight, 0), f(c.arm, 1), f(c.moment, 1)];
    }) : [[{ content: 'No cargo or equipment changes', colSpan: 5, styles: { textColor: MUTE, fontStyle: 'italic' } }]];
    table('3.  Cargo / Equipment Changes', {
      head: [['Item', 'Action', 'Weight (lb)', 'Arm (in)', 'Moment (/1000)']],
      body: cargoBody,
      foot: [['Total cargo +/-', '', f(r.cargoWeight, 0), '', f(r.cargoMoment, 1)]],
      columnStyles: { 2: right, 3: right, 4: right },
      didParseCell: function (d) {
        if (d.section === 'foot' && d.column.index > 1) d.cell.styles.halign = 'right';
        if (d.section === 'body' && d.column.index === 1) d.cell.styles.textColor = d.cell.raw === 'Removed' ? RED : GREEN;
      }
    });

    // 4. Summary + computation
    table('4.  Weight & Moment Summary', {
      head: [['', 'Weight (lb)', 'Moment (/1000)']],
      body: [
        ['Basic aircraft', f(r.basicWeight, 0), f(r.basicMoment, 1)],
        ['+ Fuel', f(r.fuelWeight, 0), f(r.fuelMoment, 1)],
        ['+/- Cargo / equipment', f(r.cargoWeight, 0), f(r.cargoMoment, 1)]
      ],
      foot: [['Adjusted weight / moment', f(r.adjustedWeight, 0), f(r.adjustedMoment, 1)]],
      columnStyles: { 1: right, 2: right },
      didParseCell: function (d) { if (d.section !== 'body' && d.column.index > 0) d.cell.styles.halign = 'right'; }
    });

    if (y > H - 170) { doc.addPage(); y = 50; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor.apply(doc, NAVY);
    doc.text('5.  C.G. Computation', M, y); y += 10;
    var steps = [
      ['C.G. arm', 'Adjusted moment x 1000 / Adjusted weight',
        f(r.adjustedMoment, 1) + ' x 1000 / ' + f(r.adjustedWeight, 0) + '  =  ' + f(r.cgArm, 2) + ' in'],
      ['% MAC', '(C.G. arm - 786.2) / 2.419',
        '(' + f(r.cgArm, 2) + ' - 786.2) / 2.419  =  ' + f(r.percentMAC, 2) + '%'],
      ['Limit check', 'Aft C.G. limit 37% MAC',
        f(r.percentMAC, 1) + '% ' + (bad ? '>' : '<=') + ' 37%  ->  ' + (r.limitMessage || '')]
    ];
    doc.setFillColor.apply(doc, SOFT); doc.setDrawColor.apply(doc, LINE);
    doc.roundedRect(M, y, CW, steps.length * 34 + 8, 6, 6, 'FD');
    steps.forEach(function (s, i) {
      var sy = y + 20 + i * 34;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor.apply(doc, INK); doc.text(s[0], M + 14, sy);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor.apply(doc, MUTE); doc.text(s[1], M + 14, sy + 12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
      doc.setTextColor.apply(doc, i === 2 ? (bad ? RED : GREEN) : INK);
      doc.text(s[2], W - M - 14, sy + 5, { align: 'right' });
    });
    y += steps.length * 34 + 22;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor.apply(doc, MUTE);
    doc.text(doc.splitTextToSize('Fuel arms are computed from the T.O. tank curves using gallons = weight x 2 / density for the paired wing tanks ' +
      '(reserves and mains) and weight / density for the body tanks. Forward C.G. limits: use T.O. limits.', CW), M, y);
    y += 30;
    if (r.warnings && r.warnings.length) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(161, 92, 7);
      var wl = doc.splitTextToSize('Warning: ' + r.warnings.map(clean).join(' '), CW);
      doc.text(wl, M, y); y += wl.length * 11 + 4;
    }

    // ---- Signature block ----
    if (y > H - 110) { doc.addPage(); y = 60; }
    y += 24;
    doc.setDrawColor.apply(doc, INK); doc.setLineWidth(0.7);
    doc.line(M, y, M + CW * 0.6, y); doc.line(M + CW * 0.7, y, W - M, y);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor.apply(doc, MUTE);
    doc.text('A/C WT & BAL TECHNICIAN SIGNATURE', M, y + 11);
    doc.text('DATE', M + CW * 0.7, y + 11);

    // ---- Footer on every page ----
    var pages = doc.getNumberOfPages();
    for (var p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor.apply(doc, LINE); doc.setLineWidth(0.5); doc.line(M, H - 38, W - M, H - 38);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor.apply(doc, MUTE);
      doc.text('UNOFFICIAL quick reference. Decisions made using this report are the sole responsibility of the user, not the app\'s creator.', M, H - 26);
      doc.text('Based on T.O. 1C-135-5-2 (Change 8, 1 May 96) and the -2-2 series T.O.  KC-135A/D/E/R/T.  Verify against current T.O.s.', M, H - 17);
      doc.setFont('helvetica', 'bold');
      doc.text('CGKC  |  ' + (clean(meta.tail) || 'No tail #') + '  |  Page ' + p + ' of ' + pages, W - M, H - 26, { align: 'right' });
    }
    return doc;
  }

  function fileName(meta) {
    var d = meta.date || new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var tail = (meta.tail || 'KC135').replace(/[^A-Za-z0-9-]+/g, '_');
    return 'CGKC_' + tail + '_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.pdf';
  }

  root.CGKCPdf = { build: build, fileName: fileName };
})(this);
