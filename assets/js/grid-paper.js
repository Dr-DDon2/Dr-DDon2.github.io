/* Printable grid maths: paper sizes, cell sizes for graph, dot and Aida cloth,
   exact millimetre layout and a real-size SVG. Pure functions; no DOM. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GridPaper = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var MM_PER_IN = 25.4;

  var PAPER = {
    a4: { label: 'A4', w: 210, h: 297 },
    letter: { label: 'US Letter', w: 215.9, h: 279.4 },
    a3: { label: 'A3', w: 297, h: 420 },
    a5: { label: 'A5', w: 148, h: 210 },
    legal: { label: 'US Legal', w: 215.9, h: 355.6 }
  };

  /* Every cell size is stored in millimetres, because that is the unit the SVG
     and the print dialog understand. */
  var CELL = {
    mm10: { label: '10 mm square', mm: 10, type: 'square' },
    mm5: { label: '5 mm square', mm: 5, type: 'square' },
    mm4: { label: '4 mm square', mm: 4, type: 'square' },
    mm2: { label: '2 mm square', mm: 2, type: 'square' },
    in4: { label: '1/4 inch (6.35 mm)', mm: MM_PER_IN / 4, type: 'square' },
    in8: { label: '1/8 inch (3.18 mm)', mm: MM_PER_IN / 8, type: 'square' },
    dot5: { label: 'Dot grid 5 mm', mm: 5, type: 'dot' },
    dot10: { label: 'Dot grid 10 mm', mm: 10, type: 'dot' },
    dot4: { label: 'Dot grid 4 mm', mm: 4, type: 'dot' },
    aida11: { label: 'Aida 11 count (2.31 mm)', mm: MM_PER_IN / 11, type: 'aida' },
    aida14: { label: 'Aida 14 count (1.81 mm)', mm: MM_PER_IN / 14, type: 'aida' },
    aida16: { label: 'Aida 16 count (1.59 mm)', mm: MM_PER_IN / 16, type: 'aida' },
    aida18: { label: 'Aida 18 count (1.41 mm)', mm: MM_PER_IN / 18, type: 'aida' },
    custom: { label: 'Custom cell size', mm: 5, type: 'square' }
  };

  function num(v, dflt) {
    if (v === null || v === undefined || v === '') return dflt;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.+-]/g, ''));
    return isFinite(n) ? n : dflt;
  }
  function round(n, d) { var p = Math.pow(10, d === undefined ? 2 : d); return Math.round((n + 1e-9) * p) / p; }

  /* Resolve the paper, the cell and everything that follows from them, or return
     an error the page can show instead of a broken sheet. */
  function compute(cfg) {
    var c = cfg || {};
    var paperKey = PAPER[c.paper] ? c.paper : 'a4';
    var landscape = c.orientation === 'landscape';
    var paperW = landscape ? PAPER[paperKey].h : PAPER[paperKey].w;
    var paperH = landscape ? PAPER[paperKey].w : PAPER[paperKey].h;
    var margin = num(c.margin, 10);
    if (margin < 0) margin = 0;

    var cellKey = CELL[c.cell] ? c.cell : 'mm5';
    var preset = CELL[cellKey];
    var cell = preset.mm;
    if (cellKey === 'custom' || c.cell === 'custom') {
      var unit = c.customUnit === 'in' ? MM_PER_IN : 1;
      cell = num(c.customValue, 5) * unit;
    }
    var gridType = c.gridType || preset.type;
    if (['square', 'dot', 'aida'].indexOf(gridType) < 0) gridType = 'square';

    var printableW = paperW - margin * 2;
    var printableH = paperH - margin * 2;
    if (!(cell > 0)) return { error: 'Cell size must be greater than zero.' };
    if (!(printableW > 0) || !(printableH > 0)) {
      return { error: 'The margins leave no printable area on this paper size.' };
    }

    var cols = Math.floor((printableW + 1e-9) / cell);
    var rows = Math.floor((printableH + 1e-9) / cell);
    if (cols < 1 || rows < 1) {
      return { error: 'A ' + round(cell, 2) + ' mm cell does not fit inside ' + round(printableW, 1) + ' × ' + round(printableH, 1) + ' mm of printable area.' };
    }
    /* Every cell becomes SVG lines or dots. A tiny custom cell on a big sheet
       can ask for millions of elements and lock the tab, so stop at a size
       that still prints but cannot hang the browser. */
    if (cols * rows > 60000) {
      return { error: 'That grid would be ' + cols + ' × ' + rows + ' = ' + (cols * rows).toLocaleString('en-US') +
        ' cells, over the 60,000-cell limit for one sheet. Use a larger cell or a smaller paper size.' };
    }

    var contentW = cols * cell;
    var contentH = rows * cell;
    var offsetX = margin + (printableW - contentW) / 2;
    var offsetY = margin + (printableH - contentH) / 2;

    var guideEvery = num(c.guideEvery, 5);
    if ([0, 5, 10].indexOf(guideEvery) < 0) guideEvery = 5;

    var guidesX = [], guidesY = [], i;
    if (guideEvery > 0) {
      for (i = guideEvery; i < cols; i += guideEvery) guidesX.push(offsetX + i * cell);
      for (i = guideEvery; i < rows; i += guideEvery) guidesY.push(offsetY + i * cell);
    }

    var lineWidth = num(c.lineWidth, 0.2);
    if (lineWidth <= 0) lineWidth = 0.2;

    return {
      paper: paperKey, paperLabel: PAPER[paperKey].label, orientation: landscape ? 'landscape' : 'portrait',
      paperW: paperW, paperH: paperH, margin: margin,
      printableW: printableW, printableH: printableH,
      cellKey: cellKey, cell: round(cell, 4), cellLabel: cellKey === 'custom' ? round(cell, 1) + ' mm custom' : preset.label,
      gridType: gridType,
      cols: cols, rows: rows, totalCells: cols * rows,
      contentW: round(contentW, 2), contentH: round(contentH, 2),
      offsetX: round(offsetX, 3), offsetY: round(offsetY, 3),
      slackX: round(printableW - contentW, 2), slackY: round(printableH - contentH, 2),
      guideEvery: guideEvery, guidesX: guidesX.map(function (v) { return round(v, 3); }),
      guidesY: guidesY.map(function (v) { return round(v, 3); }),
      lineWidth: lineWidth,
      centerX: round(offsetX + contentW / 2, 3), centerY: round(offsetY + contentH / 2, 3),
      stitchCount: gridType === 'aida' ? cols * rows : null,
      count: gridType === 'aida' ? Math.round(MM_PER_IN / cell) : null,
      showNumbers: c.showNumbers !== false,
      centerMarks: c.centerMarks !== false
    };
  }

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* A real-size SVG: the width and height attributes are in millimetres, so a
     browser or a print dialog reproduces the sheet at 100% scale. */
  function buildSvg(cfg, opts) {
    var o = opts || {};
    var g = compute(cfg);
    if (g.error) return '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm"><text x="1" y="5" font-size="2">' + esc(g.error) + '</text></svg>';
    var color = o.color || cfg && cfg.lineColor || '#1f2937';
    var lw = g.lineWidth;
    var out = [];
    out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + g.paperW + 'mm" height="' + g.paperH + 'mm" ' +
      'viewBox="0 0 ' + g.paperW + ' ' + g.paperH + '">');
    out.push('<rect width="' + g.paperW + '" height="' + g.paperH + '" fill="#ffffff"/>');

    var i, x, y;
    if (g.gridType === 'dot') {
      for (i = 0; i <= g.cols; i++) {
        for (var j = 0; j <= g.rows; j++) {
          x = g.offsetX + i * g.cell;
          y = g.offsetY + j * g.cell;
          var big = g.guideEvery > 0 && i % g.guideEvery === 0 && j % g.guideEvery === 0;
          out.push('<circle cx="' + round(x, 3) + '" cy="' + round(y, 3) + '" r="' + round(lw * (big ? 2.6 : 1.5), 3) + '" fill="' + color + '"/>');
        }
      }
    } else {
      for (i = 0; i <= g.cols; i++) {
        x = g.offsetX + i * g.cell;
        var boldX = g.guideEvery > 0 && i > 0 && i < g.cols && i % g.guideEvery === 0;
        out.push('<line x1="' + round(x, 3) + '" y1="' + round(g.offsetY, 3) + '" x2="' + round(x, 3) + '" y2="' +
          round(g.offsetY + g.contentH, 3) + '" stroke="' + color + '" stroke-width="' + round(boldX ? lw * 2.2 : lw, 3) + '"/>');
      }
      for (i = 0; i <= g.rows; i++) {
        y = g.offsetY + i * g.cell;
        var boldY = g.guideEvery > 0 && i > 0 && i < g.rows && i % g.guideEvery === 0;
        out.push('<line x1="' + round(g.offsetX, 3) + '" y1="' + round(y, 3) + '" x2="' + round(g.offsetX + g.contentW, 3) + '" y2="' +
          round(y, 3) + '" stroke="' + color + '" stroke-width="' + round(boldY ? lw * 2.2 : lw, 3) + '"/>');
      }
      if (g.gridType === 'aida') {
        for (i = 0; i <= g.cols; i++) {
          for (var k = 0; k <= g.rows; k++) {
            out.push('<circle cx="' + round(g.offsetX + i * g.cell, 3) + '" cy="' + round(g.offsetY + k * g.cell, 3) +
              '" r="' + round(g.cell * 0.09, 3) + '" fill="#ffffff" stroke="' + color + '" stroke-width="' + round(lw * 0.6, 3) + '"/>');
          }
        }
      }
    }

    if (g.showNumbers && g.guideEvery > 0) {
      var fs = Math.min(3.2, Math.max(2, g.cell * 0.55));
      for (i = g.guideEvery; i < g.cols; i += g.guideEvery) {
        x = g.offsetX + i * g.cell;
        out.push('<text x="' + round(x, 3) + '" y="' + round(g.offsetY - 1.4, 3) + '" text-anchor="middle" ' +
          'font-family="Helvetica, Arial, sans-serif" font-size="' + round(fs, 2) + '" fill="' + color + '">' + i + '</text>');
      }
      for (i = g.guideEvery; i < g.rows; i += g.guideEvery) {
        y = g.offsetY + i * g.cell;
        out.push('<text x="' + round(g.offsetX - 1.4, 3) + '" y="' + round(y + fs / 3, 3) + '" text-anchor="end" ' +
          'font-family="Helvetica, Arial, sans-serif" font-size="' + round(fs, 2) + '" fill="' + color + '">' + i + '</text>');
      }
    }

    if (g.centerMarks) {
      var s = Math.min(4.5, Math.max(2.5, g.cell * 0.7));
      out.push('<path d="M' + round(g.centerX - s, 3) + ' ' + round(g.offsetY - s - 1.2, 3) +
        ' L' + round(g.centerX + s, 3) + ' ' + round(g.offsetY - s - 1.2, 3) +
        ' L' + round(g.centerX, 3) + ' ' + round(g.offsetY - 1.2, 3) + ' Z" fill="' + color + '"/>');
      out.push('<path d="M' + round(g.offsetX - s - 1.2, 3) + ' ' + round(g.centerY - s, 3) +
        ' L' + round(g.offsetX - s - 1.2, 3) + ' ' + round(g.centerY + s, 3) +
        ' L' + round(g.offsetX - 1.2, 3) + ' ' + round(g.centerY, 3) + ' Z" fill="' + color + '"/>');
      out.push('<line x1="' + round(g.offsetX, 3) + '" y1="' + round(g.centerY, 3) + '" x2="' + round(g.offsetX + g.contentW, 3) +
        '" y2="' + round(g.centerY, 3) + '" stroke="' + color + '" stroke-width="' + round(lw * 0.8, 3) + '" stroke-dasharray="' +
        round(g.cell * 0.6, 2) + ' ' + round(g.cell * 0.6, 2) + '" opacity="0.55"/>');
      out.push('<line x1="' + round(g.centerX, 3) + '" y1="' + round(g.offsetY, 3) + '" x2="' + round(g.centerX, 3) + '" y2="' +
        round(g.offsetY + g.contentH, 3) + '" stroke="' + color + '" stroke-width="' + round(lw * 0.8, 3) + '" stroke-dasharray="' +
        round(g.cell * 0.6, 2) + ' ' + round(g.cell * 0.6, 2) + '" opacity="0.55"/>');
    }
    out.push('</svg>');
    return out.join('');
  }

  function summary(cfg) {
    var g = compute(cfg);
    if (g.error) return g;
    return {
      headline: g.cols + ' × ' + g.rows + ' cells',
      detail: g.paperLabel + ' ' + g.orientation + ' · ' + g.cellLabel + ' · ' +
        round(g.contentW, 1) + ' × ' + round(g.contentH, 1) + ' mm used',
      paperW: g.paperW, paperH: g.paperH
    };
  }

  return {
    MM_PER_IN: MM_PER_IN,
    PAPER: PAPER,
    CELL: CELL,
    compute: compute,
    buildSvg: buildSvg,
    summary: summary,
    round: round
  };
});
