/* Guitar chord diagram model: tunings, presets, geometry and SVG output.
   Pure functions; usable in the browser (window.GuitarChord) and in tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GuitarChord = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var STRING_COUNT = 6;
  var OPEN_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  /* Six strings, lowest (thickest) first. MIDI numbers let the page name the
     note a dot actually sounds, which is what a capo or alternate tuning changes. */
  var TUNINGS = {
    standard: { label: 'Standard E A D G B E', notes: ['E', 'A', 'D', 'G', 'B', 'E'], midi: [40, 45, 50, 55, 59, 64] },
    dropd: { label: 'Drop D — D A D G B E', notes: ['D', 'A', 'D', 'G', 'B', 'E'], midi: [38, 45, 50, 55, 59, 64] },
    dadgad: { label: 'DADGAD — D A D G A D', notes: ['D', 'A', 'D', 'G', 'A', 'D'], midi: [38, 45, 50, 55, 57, 62] },
    openg: { label: 'Open G — D G D G B D', notes: ['D', 'G', 'D', 'G', 'B', 'D'], midi: [38, 43, 50, 55, 59, 62] },
    opend: { label: 'Open D — D A D F# A D', notes: ['D', 'A', 'D', 'F#', 'A', 'D'], midi: [38, 45, 50, 54, 57, 62] },
    halfdown: { label: 'Half-step down — Eb Ab Db Gb Bb Eb', notes: ['D#', 'G#', 'C#', 'F#', 'A#', 'D#'], midi: [39, 44, 49, 54, 58, 63] }
  };

  /* Common open-position voicings. -1 = muted, 0 = open, n = fret number.
     fingers: 0 = no number shown, 1-4 = index to pinky. A finger used on two
     or more strings at the same fret is drawn as a barre. */
  var PRESETS = [
    { name: 'C', frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
    { name: 'G', frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
    { name: 'D', frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
    { name: 'A', frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
    { name: 'E', frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
    { name: 'Am', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
    { name: 'Em', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
    { name: 'Dm', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
    { name: 'F', frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1] },
    { name: 'B7', frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },
    { name: 'G7', frets: [3, 2, 0, 0, 0, 1], fingers: [3, 2, 0, 0, 0, 1] },
    { name: 'Cadd9', frets: [-1, 3, 2, 0, 3, 3], fingers: [0, 2, 1, 0, 3, 4] },
    { name: 'Dsus4', frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 3, 4] },
    { name: 'Am7', frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
    { name: 'E7', frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
    { name: 'A7', frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 2, 0, 3, 0] },
    { name: 'D7', frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
    { name: 'Cmaj7', frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
    { name: 'Fmaj7', frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
    { name: 'Bm', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1] },
    { name: 'B♭', frets: [-1, 1, 3, 3, 3, 1], fingers: [0, 1, 3, 3, 3, 1] },
    { name: 'G5', frets: [3, 5, 5, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0] }
  ];

  function num(v, dflt) {
    if (v === null || v === undefined || v === '') return dflt;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.+-]/g, ''));
    return isFinite(n) ? n : dflt;
  }
  function clamp(n, lo, hi) { return n < lo ? lo : (n > hi ? hi : n); }
  function int(v, dflt) { var n = num(v, dflt); return Math.round(isFinite(n) ? n : dflt); }

  /* The highest fret the model draws. The fret window may start as far up as
     this, so a dot at fret 24 can always be brought into view instead of being
     silently clipped off the top of the grid. */
  var MAX_FRET = 24;

  /* Keep a diagram inside a readable window: 4 to 6 frets, starting at 1 or later,
     and never starting above the highest dot. */
  function normalize(state) {
    var s = state || {};
    var fretCount = clamp(int(s.fretCount, 5), 4, 6);
    var startFret = clamp(int(s.startFret, 1), 1, MAX_FRET);
    var frets = [];
    var fingers = [];
    for (var i = 0; i < STRING_COUNT; i++) {
      var f = int((s.frets || [])[i], -1);
      frets.push(clamp(f, -1, MAX_FRET));
      var g = int((s.fingers || [])[i], 0);
      fingers.push(clamp(g, 0, 4));
    }
    var hi = -1;
    for (i = 0; i < STRING_COUNT; i++) if (frets[i] > hi) hi = frets[i];
    if (hi > startFret + fretCount - 1) startFret = clamp(hi - fretCount + 1, 1, MAX_FRET);
    if (hi > 0 && startFret > 1 && hi < startFret) startFret = clamp(hi, 1, MAX_FRET);
    if (startFret === 1 && hi > fretCount) startFret = Math.max(1, hi - fretCount + 1);
    var tuningKey = TUNINGS[s.tuning] ? s.tuning : 'standard';
    var name = String(s.name === undefined || s.name === null ? 'C' : s.name).slice(0, 24);
    return {
      name: name,
      tuning: tuningKey,
      frets: frets,
      fingers: fingers,
      startFret: startFret,
      fretCount: fretCount
    };
  }

  function fromPreset(name) {
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].name === name) {
        return normalize({
          name: PRESETS[i].name, frets: PRESETS[i].frets.slice(), fingers: PRESETS[i].fingers.slice(),
          startFret: 1, fretCount: 5, tuning: 'standard'
        });
      }
    }
    return null;
  }

  /* Note sounded when a string is pressed at a fret (0 = open), for the tuning. */
  function noteAtFret(tuningKey, stringIndex, fret) {
    var t = TUNINGS[tuningKey] || TUNINGS.standard;
    var midi = t.midi[stringIndex] + Math.max(0, fret);
    return { name: OPEN_NOTES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, midi: midi };
  }

  var DEFAULT_GEOM = {
    width: 260, height: 356, padX: 30, padTop: 78, padBottom: 34,
    stringGap: null, fretGap: null
  };

  /* Geometry in user units (the SVG viewBox). Everything the renderer and the
     hit-testing click zones need comes from here, so a test can assert it. */
  function layout(state, opts) {
    var s = normalize(state);
    var o = opts || {};
    var width = num(o.width, DEFAULT_GEOM.width);
    var padX = num(o.padX, DEFAULT_GEOM.padX);
    var padTop = num(o.padTop, DEFAULT_GEOM.padTop);
    var padBottom = num(o.padBottom, DEFAULT_GEOM.padBottom);
    var fretGap = num(o.fretGap, 40);
    var boardW = width - padX * 2;
    var stringGap = boardW / (STRING_COUNT - 1);
    var boardH = fretGap * s.fretCount;
    var height = o.height ? num(o.height, DEFAULT_GEOM.height) : padTop + boardH + padBottom;
    var boardX = padX;
    var boardY = padTop;

    var stringX = [], i;
    for (i = 0; i < STRING_COUNT; i++) stringX.push(boardX + stringGap * i);
    var fretY = [];
    for (i = 0; i <= s.fretCount; i++) fretY.push(boardY + fretGap * i);

    var dots = [], markers = [], bars = [];
    for (i = 0; i < STRING_COUNT; i++) {
      var f = s.frets[i];
      if (f === -1) markers.push({ string: i, type: 'mute', x: stringX[i], y: boardY - 16 });
      else if (f === 0) markers.push({ string: i, type: 'open', x: stringX[i], y: boardY - 16 });
      else if (f >= s.startFret && f < s.startFret + s.fretCount) {
        var row = f - s.startFret;
        dots.push({
          string: i, fret: f, finger: s.fingers[i],
          x: stringX[i], y: boardY + fretGap * (row + 0.5),
          note: noteAtFret(s.tuning, i, f).name
        });
      }
    }

    /* A finger that holds two or more strings at one fret is a barre. */
    var groups = {};
    for (i = 0; i < dots.length; i++) {
      var d = dots[i];
      if (!d.finger) continue;
      var key = d.fret + ':' + d.finger;
      (groups[key] = groups[key] || []).push(d);
    }
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (g.length < 2) return;
      var minX = g[0].x, maxX = g[0].x;
      g.forEach(function (d) { if (d.x < minX) minX = d.x; if (d.x > maxX) maxX = d.x; });
      bars.push({ fret: g[0].fret, finger: g[0].finger, x1: minX, x2: maxX, y: g[0].y, strings: g.length });
    });

    /* Click zones: one per string per visible fret, plus open/mute zones above. */
    var cells = [];
    for (i = 0; i < STRING_COUNT; i++) {
      cells.push({ string: i, fret: 0, kind: 'open', x: stringX[i] - stringGap / 2, y: boardY - 30, w: stringGap, h: 28 });
      for (var r = 0; r < s.fretCount; r++) {
        cells.push({
          string: i, fret: s.startFret + r, kind: 'fret',
          x: stringX[i] - stringGap / 2, y: boardY + fretGap * r, w: stringGap, h: fretGap
        });
      }
    }

    return {
      state: s, width: width, height: height, padX: padX, padTop: padTop, titleY: 30,
      board: { x: boardX, y: boardY, w: boardW, h: boardH },
      stringX: stringX, stringGap: stringGap, fretY: fretY, fretGap: fretGap,
      dots: dots, markers: markers, bars: bars, cells: cells,
      tuning: TUNINGS[s.tuning]
    };
  }

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var PALETTE_EXPORT = { ink: '#101828', line: '#475467', accent: '#4f46e5', soft: '#ffffff' };

  /* The diagram as a standalone SVG string. Colours are explicit so the same
     string can be saved as a file or drawn onto a canvas for the PNG export. */
  function buildSvg(state, opts) {
    var o = opts || {};
    var L = layout(state, o);
    var s = L.state;
    var ink = o.ink || PALETTE_EXPORT.ink;
    var line = o.line || PALETTE_EXPORT.line;
    var accent = o.accent || PALETTE_EXPORT.accent;
    var bg = o.background || 'none';
    var showFingers = o.showFingers !== false;
    var showTuning = o.showTuning !== false;
    var showNotes = !!o.showNotes;
    var fontScale = num(o.fontScale, 1);
    var out = [];
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + L.width + ' ' + L.height +
      '" width="' + L.width + '" height="' + L.height + '" role="img" aria-label="' +
      esc(s.name + ' guitar chord diagram') + '">');
    if (bg !== 'none') out.push('<rect width="' + L.width + '" height="' + L.height + '" fill="' + bg + '"/>');

    out.push('<text x="' + (L.width / 2) + '" y="30" text-anchor="middle" font-family="Georgia, Times, serif" ' +
      'font-size="' + (24 * fontScale) + '" font-weight="700" fill="' + ink + '">' + esc(s.name || 'Chord') + '</text>');

    if (s.startFret > 1) {
      out.push('<text x="' + (L.board.x - 12) + '" y="' + (L.board.y + L.fretGap * 0.72) + '" text-anchor="end" ' +
        'font-family="Helvetica, Arial, sans-serif" font-size="' + (12 * fontScale) + '" fill="' + ink + '">' +
        s.startFret + 'fr</text>');
    }

    for (var i = 0; i <= s.fretCount; i++) {
      var y = L.fretY[i];
      var top = i === 0;
      var thick = top && s.startFret === 1;
      out.push('<line x1="' + L.board.x + '" y1="' + y + '" x2="' + (L.board.x + L.board.w) + '" y2="' + y +
        '" stroke="' + line + '" stroke-width="' + (thick ? 5 : 1.2) + '"/>');
    }
    for (i = 0; i < STRING_COUNT; i++) {
      out.push('<line x1="' + L.stringX[i] + '" y1="' + L.board.y + '" x2="' + L.stringX[i] + '" y2="' +
        (L.board.y + L.board.h) + '" stroke="' + line + '" stroke-width="' + (1 + (STRING_COUNT - 1 - i) * 0.32).toFixed(2) + '"/>');
    }

    L.markers.forEach(function (m) {
      if (m.type === 'mute') {
        out.push('<text x="' + m.x + '" y="' + (m.y + 5) + '" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" ' +
          'font-size="' + (13 * fontScale) + '" font-weight="700" fill="' + ink + '">X</text>');
      } else {
        out.push('<circle cx="' + m.x + '" cy="' + (m.y - 1) + '" r="' + (5.2 * fontScale) + '" fill="none" stroke="' + ink + '" stroke-width="1.6"/>');
     }
    });

    L.bars.forEach(function (b) {
      var r = 9 * fontScale;
      out.push('<rect x="' + (b.x1 - r) + '" y="' + (b.y - r) + '" width="' + (b.x2 - b.x1 + r * 2) + '" height="' + (r * 2) +
        '" rx="' + r + '" fill="' + accent + '"/>');
      if (showFingers) {
        out.push('<text x="' + ((b.x1 + b.x2) / 2) + '" y="' + (b.y + 4.4 * fontScale) + '" text-anchor="middle" ' +
          'font-family="Helvetica, Arial, sans-serif" font-size="' + (11 * fontScale) + '" font-weight="700" fill="#ffffff">' + b.finger + '</text>');
      }
    });

    L.dots.forEach(function (d) {
      var isBarre = L.bars.some(function (b) { return b.fret === d.fret && b.finger === d.finger && d.finger > 0; });
      if (!isBarre) {
        out.push('<circle cx="' + d.x + '" cy="' + d.y + '" r="' + (9 * fontScale) + '" fill="' + accent + '"/>');
        if (showFingers && d.finger) {
          out.push('<text x="' + d.x + '" y="' + (d.y + 4.4 * fontScale) + '" text-anchor="middle" ' +
            'font-family="Helvetica, Arial, sans-serif" font-size="' + (11 * fontScale) + '" font-weight="700" fill="#ffffff">' + d.finger + '</text>');
        }
      }
      if (showNotes) {
        out.push('<text x="' + d.x + '" y="' + (d.y + 20) + '" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" ' +
          'font-size="' + (9 * fontScale) + '" fill="' + line + '">' + esc(d.note) + '</text>');
      }
    });

    if (showTuning) {
      var ty = L.board.y + L.board.h + 20;
      L.tuning.notes.forEach(function (n, idx) {
        var f = s.frets[idx];
        var bad = f === -1;
        out.push('<text x="' + L.stringX[idx] + '" y="' + ty + '" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" ' +
          'font-size="' + (10 * fontScale) + '" fill="' + (bad ? line : ink) + '">' + esc(n) + '</text>');
      });
    }
    out.push('</svg>');
    return out.join('');
  }

  /* Fret dots in a compact text form, handy for the URL-free copy button. */
  function toText(state) {
    var s = normalize(state);
    var parts = [];
    for (var i = 0; i < STRING_COUNT; i++) {
      parts.push(s.frets[i] === -1 ? 'x' : String(s.frets[i]));
    }
    return s.name + '  [' + parts.join(' ') + ']  from fret ' + s.startFret;
  }

  return {
    STRING_COUNT: STRING_COUNT,
    TUNINGS: TUNINGS,
    PRESETS: PRESETS,
    normalize: normalize,
    fromPreset: fromPreset,
    noteAtFret: noteAtFret,
    layout: layout,
    buildSvg: buildSvg,
    toText: toText,
    PALETTE_EXPORT: PALETTE_EXPORT
  };
});
