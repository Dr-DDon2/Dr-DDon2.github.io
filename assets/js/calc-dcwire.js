/* 12 V / 24 V / 48 V DC wire gauge, voltage drop and fuse sizing for vans,
   RVs, boats, trailers and solar. Pure functions; usable in the browser
   (window.DcWireCalc) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.DcWireCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function num(v, dflt) {
    if (v === null || v === undefined || v === '') return dflt === undefined ? 0 : dflt;
    var n = Number(String(v).replace(/[,\s$%]/g, ''));
    return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
  }
  function clampMin0(n) { return n < 0 ? 0 : n; }
  function round(n, d) {
    var p = Math.pow(10, d === undefined ? 2 : d);
    return Math.round((n + Number.EPSILON) * p) / p;
  }

  var FT_PER_M = 3.280839895;

  /* Resistivity in ohm per circular mil per foot, from NEC Chapter 9 Table 8
     (uncoated conductors at 75 °C). At 20 °C copper is about 10.4, so these
     numbers are the conservative end — the drop you will actually see on a
     warm day. */
  var RHO = { cu: 12.9, al: 21.2 };

  /* Standard AWG sizes from 14 AWG up to 4/0, with circular mils, the metric
     equivalent cross-section and the NEC 310.16 ampacity for not more than
     three current-carrying conductors in a raceway or cable at 75 °C.
     14 AWG is the smallest size NEC lists for a power circuit; smaller wire is
     only appropriate for signal wiring. */
  var SIZES = [
    { awg: '14', cm: 4110, mm2: 2.08, ampCu: 15, ampAl: null },
    { awg: '12', cm: 6530, mm2: 3.31, ampCu: 20, ampAl: null },
    { awg: '10', cm: 10380, mm2: 5.26, ampCu: 30, ampAl: null },
    { awg: '8', cm: 16510, mm2: 8.37, ampCu: 50, ampAl: 40 },
    { awg: '6', cm: 26240, mm2: 13.3, ampCu: 65, ampAl: 50 },
    { awg: '4', cm: 41740, mm2: 21.2, ampCu: 85, ampAl: 65 },
    { awg: '3', cm: 52620, mm2: 26.7, ampCu: 100, ampAl: 75 },
    { awg: '2', cm: 66360, mm2: 33.6, ampCu: 115, ampAl: 90 },
    { awg: '1', cm: 83690, mm2: 42.4, ampCu: 130, ampAl: 100 },
    { awg: '1/0', cm: 105600, mm2: 53.5, ampCu: 150, ampAl: 120 },
    { awg: '2/0', cm: 133100, mm2: 67.4, ampCu: 175, ampAl: 135 },
    { awg: '3/0', cm: 167800, mm2: 85.0, ampCu: 200, ampAl: 155 },
    { awg: '4/0', cm: 211600, mm2: 107, ampCu: 230, ampAl: 180 }
  ];

  var FUSES = [1, 2, 3, 4, 5, 6, 7.5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90,
    100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500];

  function ampacityOf(size, conductor) {
    if (conductor === 'al') return size.ampAl;
    return size.ampCu;
  }

  function nextFuse(amps) {
    for (var i = 0; i < FUSES.length; i++) {
      if (FUSES[i] >= amps - 1e-9) return FUSES[i];
    }
    return null; /* no listed fuse can carry the required current */
  }

  /* Smallest standard size whose ampacity carries the load, or null when the
     conductor type is not made small enough to matter. */
  function sizeForAmpacity(amps, conductor) {
    for (var i = 0; i < SIZES.length; i++) {
      var a = ampacityOf(SIZES[i], conductor);
      if (a !== null && a !== undefined && a >= amps) return SIZES[i];
    }
    return null;
  }

  /**
   * compute(input)
   *   voltage        system voltage (12, 24, 48 ...)
   *   loadMode       'amps' | 'watts'
   *   current        amps when loadMode is 'amps'
   *   watts          watts when loadMode is 'watts'
   *   powerFactor    only used with watts and a motor load (default 1)
   *   length         one-way run length
   *   lengthUnit     'ft' | 'm'
   *   conductor      'cu' | 'al'
   *   maxDropPct     allowed voltage drop, percent (1, 2, 3, 5, 10)
   */
  function compute(input) {
    var i = input || {};
    var voltage = num(i.voltage, 12);
    var conductor = i.conductor === 'al' ? 'al' : 'cu';
    var lengthUnit = i.lengthUnit === 'm' ? 'm' : 'ft';
    var length = clampMin0(num(i.length));
    var maxDropPct = clampMin0(num(i.maxDropPct, 3));
    var loadMode = i.loadMode === 'watts' ? 'watts' : 'amps';
    var pf = num(i.powerFactor, 1);
    if (!(pf > 0) || pf > 1) pf = 1;

    if (!(voltage > 0)) return { error: 'Enter the system voltage — 12 V, 24 V or 48 V for most vans, boats and solar systems.' };
    if (!(length > 0)) return { error: 'Enter the one-way cable run in feet or metres. Measure the real route, not the straight line.' };
    if (!(maxDropPct > 0) || maxDropPct > 50) return { error: 'The allowed voltage drop has to be between 0.1 and 50 percent. 3 percent is the usual target.' };

    var amps;
    if (loadMode === 'watts') {
      var watts = clampMin0(num(i.watts));
      if (!(watts > 0)) return { error: 'Enter the load in watts, or switch to amps and enter the current.' };
      amps = watts / (voltage * pf);
    } else {
      amps = clampMin0(num(i.current));
      if (!(amps > 0)) return { error: 'Enter the load current in amps — the number on the breaker, fuse or nameplate.' };
    }

    var lengthFt = lengthUnit === 'm' ? length * FT_PER_M : length;
    var roundTripFt = lengthFt * 2;
    var rho = RHO[conductor];
    var maxDropV = voltage * maxDropPct / 100;

    /* A = 2 rho I L / E, with L one-way: circular mils required for the drop. */
    var cmRequired = rho * amps * roundTripFt / maxDropV;
    if (![amps, roundTripFt, maxDropV, cmRequired, amps * amps * rho * roundTripFt].every(Number.isFinite)) {
      return { error: 'The entered circuit is outside the numerical range of this calculator.' };
    }
    var dropPicked = null;
    for (var s = 0; s < SIZES.length; s++) {
      if (SIZES[s].cm >= cmRequired) { dropPicked = SIZES[s]; break; }
    }

    /* A continuous load is sized at 125 percent of its current (NEC 210.19(A),
       and the same rule behind the 125 percent fuse). Sizing the conductor at
       100 percent and then fitting a 125 percent fuse is how a 150 A inverter
       ends up on 1/0 cable with a 200 A fuse it cannot survive. */
    var ampacityRequired = amps * 1.25;
    var ampPicked = sizeForAmpacity(ampacityRequired, conductor);
    var fuseNeeded = ampacityRequired;
    var fuse = nextFuse(fuseNeeded);
    var fusePicked = fuse === null ? null : sizeForAmpacity(fuse, conductor);
    var beyondFuse = !fusePicked;

    var chosen = dropPicked;
    var limitedBy = 'voltage drop';
    var beyondDrop = false;
    var beyondAmpacity = false;
    if (!chosen) {
      chosen = SIZES[SIZES.length - 1];
      limitedBy = 'run length';
      beyondDrop = true;
    }
    if (!ampPicked) {
      beyondAmpacity = true;
      chosen = SIZES[SIZES.length - 1];
      limitedBy = 'ampacity';
    } else if (SIZES.indexOf(ampPicked) > SIZES.indexOf(chosen)) {
      chosen = ampPicked;
      limitedBy = 'ampacity';
    }
    if (!beyondDrop && !beyondAmpacity && fusePicked &&
        SIZES.indexOf(fusePicked) > SIZES.indexOf(chosen)) {
      chosen = fusePicked;
      limitedBy = 'fuse';
    }
    if (beyondDrop && beyondAmpacity) limitedBy = 'both';

    var ampacity = ampacityOf(chosen, conductor);
    var resistance = rho * roundTripFt / chosen.cm;      /* ohms over the run */
    var dropV = amps * resistance;
    var dropPct = dropV / voltage * 100;
    var voltsAtLoad = voltage - dropV;
    var lossW = amps * amps * resistance;
    var fuseOk = fuse !== null && fuse >= fuseNeeded - 1e-9 &&
      ampacity !== null && ampacity !== undefined && fuse <= ampacity;
    var wireAdequate = !beyondDrop && !beyondAmpacity;
    var adequate = wireAdequate && !beyondFuse && fuseOk;

    var table = SIZES.map(function (size) {
      var r = rho * roundTripFt / size.cm;
      var d = amps * r;
      var amp = ampacityOf(size, conductor);
      return {
        awg: size.awg,
        mm2: size.mm2,
        ampacity: amp,
        dropV: d,
        dropPct: d / voltage * 100,
        voltsAtLoad: voltage - d,
        lossW: amps * amps * r,
        passesDrop: d <= maxDropV + 1e-9,
        passesAmp: amp === null || amp === undefined ? false : amp >= ampacityRequired,
        passesFuse: fuse !== null && amp !== null && amp !== undefined && amp >= fuse,
        isChosen: adequate && size.awg === chosen.awg
      };
    });

    var notes = [];
    if (limitedBy === 'ampacity' && !beyondAmpacity) {
      notes.push('Voltage drop alone would accept ' + (dropPicked ? dropPicked.awg + ' AWG' : 'more than 4/0') +
        ', but ' + amps.toFixed(1) + ' A continuous needs a conductor rated at least ' + round(ampacityRequired, 1) +
        ' A (125 percent), which is ' + chosen.awg + ' AWG. The heavier wire wins.');
    }
    if (beyondAmpacity) {
      notes.push('A ' + amps.toFixed(1) + ' A continuous load needs ' + round(ampacityRequired, 1) +
        ' A of conductor ampacity, above the ' + ampacityOf(SIZES[SIZES.length - 1], conductor) +
        ' A limit of 4/0 for this conductor. Consult a qualified designer for a larger circuit or higher system voltage.');
    }
    if (beyondDrop) {
      notes.push('Even 4/0 cannot hold the drop under ' + maxDropPct + ' percent over ' + round(lengthFt, 1) +
        ' ft at ' + amps.toFixed(1) + ' A. Shorten the run, raise the system voltage to 24 V or 48 V, or move the load closer to the battery.');
    }
    if (conductor === 'al') {
      notes.push('Aluminium needs roughly 60 percent more cross-section than copper for the same drop, and it needs terminals rated for aluminium. On a boat or a van, tinned copper is the usual choice.');
    }
    if (limitedBy === 'fuse') {
      notes.push('The next listed fuse is ' + fuse + ' A, so the conductor was increased to ' +
        chosen.awg + ' AWG to carry that fuse as well as the continuous load.');
    }
    if (beyondFuse || !fuseOk) {
      notes.push('No suitable cable and fuse combination in this table meets all current limits. Do not substitute a smaller fuse or build this circuit from this estimate.');
    }
    if (maxDropPct >= 10) {
      notes.push('A 10 percent drop takes a 12 V battery to 10.8 V at the load, which is a flat battery. Keep lighting and electronics under 3 percent and run motors on their own circuit.');
    }
    if (amps >= voltage * 5) {
      notes.push('Above about ' + round(voltage * 5, 0) + ' A, cable and fuse sizes on a ' + voltage +
        ' V system grow fast. That is the argument for moving up to 24 V or 48 V once the loads pass a kilowatt or two.');
    }
    notes.push('Fuse at the battery end of the positive cable, sized at 125 percent of the load and never above the cable ampacity. Ampacity here is NEC 310.16 at 75 °C with up to three conductors; an engine bay, a bundle of cables or a hot roof runs hotter, so derate.');

    return {
      voltage: voltage,
      amps: amps,
      watts: amps * voltage * pf,
      powerFactor: pf,
      lengthFt: lengthFt,
      roundTripFt: roundTripFt,
      conductor: conductor,
      maxDropPct: maxDropPct,
      maxDropV: maxDropV,
      cmRequired: cmRequired,
      awg: chosen.awg,
      awgIndex: SIZES.indexOf(chosen),
      mm2: chosen.mm2,
      limitedBy: limitedBy,
      dropPickedAwg: dropPicked ? dropPicked.awg : null,
      ampPickedAwg: ampPicked ? ampPicked.awg : null,
      ampacity: ampacity,
      ampacityRequired: ampacityRequired,
      wireAdequate: wireAdequate,
      adequate: adequate,
      beyondFuse: beyondFuse,
      beyondDrop: beyondDrop,
      beyondAmpacity: beyondAmpacity,
      resistance: resistance,
      dropV: dropV,
      dropPct: dropPct,
      voltsAtLoad: voltsAtLoad,
      lossW: lossW,
      lossPct: lossW / (voltage * amps) * 100,
      fuseNeeded: fuseNeeded,
      fuse: fuse,
      fuseOk: fuseOk,
      table: table,
      notes: notes,
      round: round
    };
  }

  return { compute: compute, SIZES: SIZES, RHO: RHO, FUSES: FUSES, round: round };
});
