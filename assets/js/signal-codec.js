/* Morse, Braille and NATO encoders/decoders plus the timing and WAV builder
   used by the audio player and the file export. Pure functions; no DOM. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SignalCodec = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var MORSE = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
    I: '..', J: '.---.', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
    Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
    Y: '-.--', Z: '--..',
    0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....',
    6: '-....', 7: '--...', 8: '---..', 9: '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--',
    '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.',
    '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-',
    '@': '.--.-.'
  };

  /* Grade 1 Braille: each character is a six-dot pattern. The numbers are the
     dot numbers, and the bit for dot n is 2^(n-1) — the same order Unicode
     uses in U+2800.
     A few print symbols are two cells in Unified English Braille: a dot-4 or
     dot-5 prefix followed by a letter-shaped root. Those entries hold an array
     of patterns, one per cell, so the encoder and decoder keep the sign whole
     instead of folding it onto a single cell that already means something
     else (a lone period, for example). */
  var BRAILLE_DOTS = {
    A: '1', B: '12', C: '14', D: '145', E: '15', F: '124', G: '1245', H: '125', I: '24', J: '245',
    K: '13', L: '123', M: '134', N: '1345', O: '135', P: '1234', Q: '12345', R: '1235', S: '234',
    T: '2345', U: '136', V: '1236', W: '2456', X: '1346', Y: '13456', Z: '1356',
    '1': '1', '2': '12', '3': '14', '4': '145', '5': '15', '6': '124', '7': '1245', '8': '125',
    '9': '24', '0': '245',
    '.': '256', ',': '2', '?': '26', '!': '235', ';': '23', ':': '25', "'": '3', '-': '36',
    '/': '34', '"': '236',
    /* UEB two-cell signs: dot 4 or dot 5 prefix, then the root. */
    '(': ['5', '126'], ')': ['5', '345'], '$': ['4', '234']
  };

  var NATO = {
    A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf',
    H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November',
    O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform',
    V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
    '0': 'Zero', '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six',
    '7': 'Seven', '8': 'Eight', '9': 'Nine'
  };

  var MORSE_REVERSE = {};
  Object.keys(MORSE).forEach(function (k) { if (MORSE[k]) MORSE_REVERSE[MORSE[k]] = k; });

  var BIT = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 32 };
  var BRAILLE_REVERSE = {};      /* one cell -> character */
  var BRAILLE_MULTI = {};        /* "prefix,root" -> character (two-cell signs) */
  function dotsToMask(dots) {
    var mask = 0;
    for (var i = 0; i < dots.length; i++) mask |= BIT[dots.charAt(i)] || 0;
    return mask;
  }
  /* A sign may be one cell (a pattern string) or several (an array of them). */
  function cellsOf(ch) {
    var v = BRAILLE_DOTS[ch];
    if (v === undefined) return null;
    return Array.isArray(v) ? v : [v];
  }
  function masksOf(ch) {
    var cells = cellsOf(ch);
    if (!cells) return null;
    return cells.map(dotsToMask);
  }
  /* Letters win over digits and punctuation when two characters share a pattern
     (a digit is its letter plus a number sign), so build the reverse map in that
     order explicitly — object key order would put integer-like keys first. */
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (ch) {
    BRAILLE_REVERSE[dotsToMask(BRAILLE_DOTS[ch])] = ch;
  });
  '0123456789.,?!;:\'-/"'.split('').forEach(function (ch) {
    var mask = dotsToMask(BRAILLE_DOTS[ch]);
    if (BRAILLE_REVERSE[mask] === undefined) BRAILLE_REVERSE[mask] = ch;
  });
  (function () {
    /* Two-cell signs are keyed by their cell masks so decoding can look one
       cell ahead without guessing which single cell means what. */
    Object.keys(BRAILLE_DOTS).forEach(function (ch) {
      var masks = masksOf(ch);
      if (masks && masks.length > 1) BRAILLE_MULTI[masks.join(',')] = ch;
    });
  })();
  /* Digits reuse the a-j patterns under a number sign, so they need their own
     lookup: the letter map above deliberately points at the letters. */
  var DIGIT_BY_MASK = {};
  '0123456789'.split('').forEach(function (ch) { DIGIT_BY_MASK[dotsToMask(BRAILLE_DOTS[ch])] = ch; });

  var CAPITAL_SIGN = 32;   /* dot 6 */
  var NUMBER_SIGN = 60;    /* dots 3456 */
  var BLANK = 0;

  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function normDots(code) {
    return str(code).replace(/[·•⋅]/g, '.').replace(/[−–—―]/g, '-').replace(/_/g, '-');
  }

  function textToMorse(text, opts) {
    var o = opts || {};
    var sep = o.wordSeparator || '/';
    var unknown = o.keepUnknown === false ? '' : '?';
    var lines = str(text).toUpperCase().split(/\r?\n/);
    return lines.map(function (line) {
      var words = line.split(/\s+/).filter(function (w) { return w.length; });
      return words.map(function (word) {
        var letters = [];
        for (var i = 0; i < word.length; i++) {
          var ch = word.charAt(i);
          var code = MORSE[ch];
          if (code) letters.push(code);
          else if (unknown) letters.push(MORSE['?']);
        }
        return letters.join(' ');
      }).filter(Boolean).join(' ' + sep + ' ');
    }).join('\n');
  }

  function morseToText(code) {
    var cleaned = normDots(code).replace(/\r/g, '');
    var lines = cleaned.split('\n');
    return lines.map(function (line) {
      var words = line.split(/\s*\/\s*|\s{3,}/).filter(function (w) { return w.trim().length; });
      return words.map(function (word) {
        var letters = word.trim().split(/\s+/);
        return letters.map(function (lettersCode) {
          var ch = MORSE_REVERSE[lettersCode];
          return ch === undefined ? '?' : ch;
        }).join('');
      }).join(' ');
    }).join('\n');
  }

  function isDigit(ch) { return ch >= '0' && ch <= '9'; }
  function isLetter(ch) { return !!BRAILLE_DOTS[ch.toUpperCase()] && !!ch.toUpperCase().match(/[A-Z]/); }

  function textToBraille(text, opts) {
    var o = opts || {};
    var useCaps = o.capitalIndicator !== false;
    var useNumbers = o.numberIndicator !== false;
    var out = [];
    var numberMode = false;
    var s = str(text);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '\n') { out.push('\n'); numberMode = false; continue; }
      if (ch === ' ') { out.push(' '); numberMode = false; continue; }
      if (ch === '\t') { out.push(' '); numberMode = false; continue; }
      if (isDigit(ch)) {
        if (useNumbers && !numberMode) out.push(String.fromCharCode(0x2800 + NUMBER_SIGN));
        numberMode = true;
        out.push(String.fromCharCode(0x2800 + dotsToMask(BRAILLE_DOTS[ch])));
        continue;
      }
      numberMode = false;
      var upper = ch.toUpperCase();
      var masks = masksOf(upper);
      if (!masks) { out.push('?'); continue; }
      if (useCaps && isLetter(ch) && ch === upper) out.push(String.fromCharCode(0x2800 + CAPITAL_SIGN));
      for (var m = 0; m < masks.length; m++) out.push(String.fromCharCode(0x2800 + masks[m]));
    }
    return out.join('');
  }

  function brailleToText(text) {
    var s = str(text);
    var out = [], capital = false, numberMode = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '\n') { out.push('\n'); numberMode = false; capital = false; continue; }
      if (ch === ' ' || ch === '\u00a0' || ch === '\t') { out.push(' '); numberMode = false; continue; }
      var cp = ch.codePointAt(0);
      if (cp < 0x2800 || cp > 0x28ff) { out.push(ch); continue; }
      var mask = cp - 0x2800;
      if (mask === CAPITAL_SIGN) { capital = true; continue; }
      if (mask === NUMBER_SIGN) { numberMode = true; continue; }
      if (mask === BLANK) { out.push(' '); continue; }
      /* A two-cell sign wins over whatever the first cell would mean alone. */
      var multi = null;
      if (i + 1 < s.length) {
        var nextCp = s.charCodeAt(i + 1);
        if (nextCp >= 0x2800 && nextCp <= 0x28ff) multi = BRAILLE_MULTI[mask + ',' + (nextCp - 0x2800)];
      }
      if (multi) {
        out.push(multi);
        capital = false; numberMode = false;
        i++;
        continue;
      }
      var decoded = BRAILLE_REVERSE[mask];
      if (decoded === undefined) { out.push('?'); capital = false; continue; }
      if (numberMode && DIGIT_BY_MASK[mask] !== undefined) {
        out.push(DIGIT_BY_MASK[mask]);
        capital = false;
        continue;
      }
      numberMode = false;
      out.push(capital ? decoded.toUpperCase() : decoded.toLowerCase());
      capital = false;
    }
    return out.join('');
  }

  function textToNato(text) {
    var s = str(text).toUpperCase();
    var out = [];
    var words = s.split(/\r?\n/);
    return words.map(function (line) {
      return line.split(/\s+/).filter(Boolean).map(function (word) {
        var parts = [];
        for (var i = 0; i < word.length; i++) {
          var ch = word.charAt(i);
          parts.push(NATO[ch] || ch);
        }
        return parts.join(' ');
      }).join(' / ');
    }).join('\n');
  }

  var WPM_DEFAULT = 18;

  /* Morse timing from the PARIS standard: one dot is 1200 / WPM milliseconds,
     a dash is three dots, the gap inside a letter one, between letters three
     and between words seven. */
  function timing(wpm) {
    var w = Number(wpm);
    if (!isFinite(w) || w <= 0) w = WPM_DEFAULT;
    if (w > 60) w = 60;
    var unit = 1200 / w;
    return {
      wpm: w, unit: unit,
      dot: unit, dash: unit * 3,
      intraGap: unit, letterGap: unit * 3, wordGap: unit * 7
    };
  }

  /* A tone / silence schedule the page can play with Web Audio or write out as a
     WAV file. Frequencies are 0 for silence. */
  function encode(text, opts) {
    var o = opts || {};
    var wpm = Number(o.wpm) || WPM_DEFAULT;
    var freq = Number(o.freq) || 700;
    var t = timing(wpm);
    var morse = o.morse !== undefined ? str(o.morse) : textToMorse(text);
    var tokens = morse.replace(/\r/g, '').split('\n').join(' / ').trim().split(/\s+/).filter(Boolean);
    var segments = [];
    var marks = [];
    var elapsed = 0;

    function tone(ms) { segments.push({ freq: freq, ms: ms, tone: true }); elapsed += ms; }
    function gap(ms) { if (ms > 0) { segments.push({ freq: 0, ms: ms, tone: false }); elapsed += ms; } }

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      /* The previous letter already emitted its three-unit letter gap, so a
         word separator only has to add the remaining four units to reach the
         seven-unit word gap. */
      if (tok === '/') { gap(t.wordGap - t.letterGap); continue; }
      var start = elapsed;
      for (var j = 0; j < tok.length; j++) {
        var sym = tok.charAt(j);
        if (sym === '.') tone(t.dot);
        else if (sym === '-') tone(t.dash);
        else continue;
        if (j < tok.length - 1) gap(t.intraGap);
      }
      marks.push({ index: marks.length, text: tok, start: start, end: elapsed });
      gap(t.letterGap);
    }
    while (segments.length && !segments[segments.length - 1].tone) segments.pop();
    var durationMs = segments.reduce(function (n, s) { return n + s.ms; }, 0);
    return { segments: segments, marks: marks, durationMs: durationMs, wpm: t.wpm, freq: freq, morse: morse };
  }

  function base64(bytes) {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var b1 = bytes[i], b2 = bytes[i + 1], b3 = bytes[i + 2];
      out += chars.charAt(b1 >> 2);
      out += chars.charAt(((b1 & 3) << 4) | ((b2 === undefined ? 0 : b2) >> 4));
      out += b2 === undefined ? '=' : chars.charAt(((b2 & 15) << 2) | ((b3 === undefined ? 0 : b3) >> 6));
      out += b3 === undefined ? '=' : chars.charAt(b3 & 63);
    }
    return out;
  }

  /* 16-bit mono PCM WAV, built by hand: a 44-byte RIFF header and then the
     samples. Sine tones with a 4 ms fade so the beeps do not click. */
  function buildWav(plan, opts) {
    var o = opts || {};
    var sampleRate = Math.round(Number(o.sampleRate) || 22050);
    var volume = typeof o.volume === 'number' ? o.volume : 0.3;
    var segs = plan && plan.segments ? plan.segments : [];
    var totalMs = segs.reduce(function (n, s) { return n + s.ms; }, 0);
    var totalSamples = Math.max(1, Math.round(totalMs * sampleRate / 1000));
    var dataBytes = totalSamples * 2;
    var buf = new Uint8Array(44 + dataBytes);
    function ascii(offset, text) {
      for (var i = 0; i < text.length; i++) buf[offset + i] = text.charCodeAt(i);
    }
    function u32(offset, value) {
      buf[offset] = value & 255;
      buf[offset + 1] = (value >> 8) & 255;
      buf[offset + 2] = (value >> 16) & 255;
      buf[offset + 3] = (value >> 24) & 255;
    }
    function u16(offset, value) {
      buf[offset] = value & 255;
      buf[offset + 1] = (value >> 8) & 255;
    }
    ascii(0, 'RIFF');
    u32(4, 36 + dataBytes);
    ascii(8, 'WAVE');
    ascii(12, 'fmt ');
    u32(16, 16);
    u16(20, 1);
    u16(22, 1);
    u32(24, sampleRate);
    u32(28, sampleRate * 2);
    u16(32, 2);
    u16(34, 16);
    ascii(36, 'data');
    u32(40, dataBytes);

    var pos = 0;
    var fadeSamples = Math.max(1, Math.round(sampleRate * 0.004));
    segs.forEach(function (seg) {
      var n = Math.round(seg.ms * sampleRate / 1000);
      var omega = 2 * Math.PI * (seg.freq || 0) / sampleRate;
      for (var i = 0; i < n && pos < totalSamples; i++, pos++) {
        var value = 0;
        if (seg.tone) {
          var env = 1;
          if (i < fadeSamples) env = i / fadeSamples;
          else if (i > n - fadeSamples) env = Math.max(0, (n - i) / fadeSamples);
          value = Math.sin(omega * i) * volume * env;
        }
        var sample = Math.max(-1, Math.min(1, value));
        var int16 = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
        if (int16 < 0) int16 += 65536;
        buf[44 + pos * 2] = int16 & 255;
        buf[44 + pos * 2 + 1] = (int16 >> 8) & 255;
      }
    });
    return { bytes: buf, sampleRate: sampleRate, samples: totalSamples, durationMs: totalMs, dataUri: 'data:audio/wav;base64,' + base64(buf) };
  }

  /* One-line answers for the page's summary cards. */
  function analyse(text) {
    var s = str(text);
    var letters = s.replace(/[^A-Za-z0-9]/g, '').length;
    var morse = textToMorse(s);
    var plan = encode(s, { wpm: WPM_DEFAULT });
    return {
      characters: s.length, letters: letters,
      morseSymbols: morse.replace(/[^.\-]/g, '').length,
      dots: (morse.match(/\./g) || []).length,
      dashes: (morse.match(/-/g) || []).length,
      words: s.split(/\s+/).filter(Boolean).length,
      seconds: Math.round(plan.durationMs / 100) / 10
    };
  }

  return {
    MORSE: MORSE,
    NATO: NATO,
    BRAILLE_DOTS: BRAILLE_DOTS,
    WPM_DEFAULT: WPM_DEFAULT,
    textToMorse: textToMorse,
    morseToText: morseToText,
    textToBraille: textToBraille,
    brailleToText: brailleToText,
    textToNato: textToNato,
    timing: timing,
    encode: encode,
    buildWav: buildWav,
    analyse: analyse
  };
});
