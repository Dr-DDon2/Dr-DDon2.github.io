/* Portable generator wattage & surge calculator — pure calculation engine.
   Works in the browser (window.GeneratorCalc) and in Node / quickjs (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GeneratorCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* Preset appliance library. `run` is the continuous draw, `surge` the first
     second or two of starting current. Values are typical residential figures:
     motor loads surge, resistive loads (heaters, kettles) do not. */
  var PRESETS = [
    { id: 'fridge', group: 'Cooling & heating', name: 'Refrigerator, 18 cu ft', run: 150, surge: 1200 },
    { id: 'freezer', group: 'Cooling & heating', name: 'Chest freezer, 15 cu ft', run: 200, surge: 1400 },
    { id: 'window-ac-8k', group: 'Cooling & heating', name: 'Window AC, 8,000 BTU', run: 700, surge: 1500 },
    { id: 'window-ac-12k', group: 'Cooling & heating', name: 'Window AC, 12,000 BTU', run: 1100, surge: 2200 },
    { id: 'central-ac', group: 'Cooling & heating', name: 'Central AC, 3 ton (hard start kit)', run: 3500, surge: 5500 },
    { id: 'mini-split', group: 'Cooling & heating', name: 'Mini-split heat pump, 12,000 BTU', run: 900, surge: 1400 },
    { id: 'furnace-blower', group: 'Cooling & heating', name: 'Gas furnace blower', run: 400, surge: 800 },
    { id: 'space-heater', group: 'Cooling & heating', name: 'Space heater, 1,500 W', run: 1500, surge: 1500 },
    { id: 'window-fan', group: 'Cooling & heating', name: 'Window fan', run: 200, surge: 400 },
    { id: 'well-pump-half', group: 'Pumps & water', name: 'Well pump, 1/2 HP', run: 750, surge: 2100 },
    { id: 'well-pump-three-quarter', group: 'Pumps & water', name: 'Well pump, 3/4 HP', run: 1100, surge: 3000 },
    { id: 'sump-pump', group: 'Pumps & water', name: 'Sump pump, 1/3 HP', run: 300, surge: 1300 },
    { id: 'pool-pump', group: 'Pumps & water', name: 'Pool pump, 1 HP', run: 1100, surge: 2400 },
    { id: 'pressure-washer', group: 'Pumps & water', name: 'Pressure washer, electric', run: 1500, surge: 2200 },
    { id: 'microwave', group: 'Kitchen', name: 'Microwave, 1,000 W cooking', run: 1500, surge: 1500 },
    { id: 'induction', group: 'Kitchen', name: 'Induction cooktop, one burner', run: 1800, surge: 1800 },
    { id: 'coffee', group: 'Kitchen', name: 'Coffee maker', run: 900, surge: 900 },
    { id: 'toaster', group: 'Kitchen', name: 'Toaster', run: 1200, surge: 1200 },
    { id: 'dishwasher', group: 'Kitchen', name: 'Dishwasher (heated dry)', run: 1200, surge: 1800 },
    { id: 'water-heater', group: 'Kitchen', name: 'Electric water heater, 4,500 W element', run: 4500, surge: 4500 },
    { id: 'router', group: 'Electronics & network', name: 'Wi-Fi router', run: 15, surge: 15 },
    { id: 'ont', group: 'Electronics & network', name: 'Fibre ONT / cable modem', run: 8, surge: 8 },
    { id: 'starlink', group: 'Electronics & network', name: 'Starlink dish (Gen 3)', run: 75, surge: 150 },
    { id: 'laptop', group: 'Electronics & network', name: 'Laptop charger', run: 65, surge: 65 },
    { id: 'tv', group: 'Electronics & network', name: 'TV, 55 inch', run: 120, surge: 120 },
    { id: 'lights', group: 'Electronics & network', name: 'LED lighting, 10 bulbs', run: 100, surge: 100 },
    { id: 'nas', group: 'Electronics & network', name: 'NAS, 2 bays', run: 35, surge: 60 },
    { id: 'cpap', group: 'Electronics & network', name: 'CPAP, no humidifier', run: 40, surge: 40 },
    { id: 'washer', group: 'Laundry & workshop', name: 'Washing machine', run: 500, surge: 1200 },
    { id: 'dryer', group: 'Laundry & workshop', name: 'Electric clothes dryer', run: 5000, surge: 5000 },
    { id: 'garage-door', group: 'Laundry & workshop', name: 'Garage door opener, 1/2 HP', run: 550, surge: 1100 },
    { id: 'table-saw', group: 'Laundry & workshop', name: 'Table saw, 10 inch', run: 1800, surge: 3600 },
    { id: 'compressor', group: 'Laundry & workshop', name: 'Air compressor, 1 HP', run: 1000, surge: 3000 },
    { id: 'ev-charger', group: 'Laundry & workshop', name: 'EV charger, Level 2', run: 7200, surge: 7200 }
  ];

  /* Inlet and outlet options, with the 80 percent continuous-load rule applied
     because a generator or inlet running flat out for hours is a fire risk. */
  var OUTLETS = [
    { key: '20a120', label: '120 V 20 A household circuit', rated: 2400 },
    { key: '30a120', label: '120 V 30 A (TT-30 RV outlet)', rated: 3600 },
    { key: '30a240', label: '240 V 30 A (L14-30 inlet)', rated: 7200 },
    { key: '50a240', label: '240 V 50 A (14-50 inlet)', rated: 12000 }
  ];

  var CONTINUOUS = 0.80;

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/,/g, '').trim();
    if (s === '') return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function round(n, d) {
    var p = Math.pow(10, d === undefined ? 2 : d);
    return Math.round(n * p) / p;
  }

  function ceilTo(n, step) {
    if (!isFinite(n) || n <= 0) return 0;
    return Math.ceil(n / step) * step;
  }

  function presetOf(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  /* A generator's peak (surge) rating is normally 1.2 to 1.5 times its running
     rating. 1.25 is the conservative middle used to size the running rating
     when the starting load is the binding constraint. */
  var SURGE_RATIO = 1.25;

  function outletFor(runW) {
    for (var i = 0; i < OUTLETS.length; i++) {
      if (OUTLETS[i].rated * CONTINUOUS >= runW) {
        return { key: OUTLETS[i].key, label: OUTLETS[i].label, rated: OUTLETS[i].rated, usable: OUTLETS[i].rated * CONTINUOUS };
      }
    }
    return { key: 'over', label: 'Above 12 kW — a transfer switch and standby unit', rated: 0, usable: 0 };
  }

  /**
   * compute(input)
   * input: {
   *   loads: [{ name, run, surge, qty }],
   *   mode: 'sequential' | 'simultaneous',
   *   marginPct: 15..25 (headroom on top of the running total),
   *   surgeMarginPct: 0..20 (extra on top of the starting total)
   * }
   */
  function compute(input) {
    var i = input || {};
    var raw = i.loads || [];
    var loads = [];
    var runTotal = 0;
    var surgeExtra = 0;
    var surgeAll = 0;
    var peak = null;

    for (var k = 0; k < raw.length; k++) {
      var item = raw[k] || {};
      var run = num(item.run);
      if (!isFinite(run) || run <= 0) continue;
      var qty = num(item.qty);
      if (!isFinite(qty) || qty < 1) qty = 1;
      qty = Math.floor(qty);
      var surge = num(item.surge);
      if (!isFinite(surge) || surge < run) surge = run;

      var rowRun = run * qty;
      var rowSurge = surge * qty;
      var rowExtra = (surge - run) * qty;

      runTotal += rowRun;
      surgeExtra += rowExtra;
      surgeAll += rowSurge;

      loads.push({
        name: String(item.name || ('Load ' + (k + 1))),
        run: run,
        surge: surge,
        qty: qty,
        rowRun: rowRun,
        rowSurge: rowSurge,
        extra: rowExtra
      });

      /* The single appliance with the biggest starting kick drives sequential sizing. */
      if (!peak || (surge - run) > (peak.surge - peak.run)) {
        peak = { name: String(item.name || 'Load'), run: run, surge: surge, extra: surge - run };
      }
    }

    if (!loads.length || runTotal <= 0) {
      return { error: 'Tick at least one appliance, or add a custom load above 0 W.' };
    }

    var mode = String(i.mode || 'sequential').toLowerCase() === 'simultaneous' ? 'simultaneous' : 'sequential';

    var marginPct = num(i.marginPct);
    if (!isFinite(marginPct)) marginPct = 20;
    marginPct = Math.max(0, Math.min(60, marginPct));

    var surgeMarginPct = num(i.surgeMarginPct);
    if (!isFinite(surgeMarginPct)) surgeMarginPct = 5;
    surgeMarginPct = Math.max(0, Math.min(40, surgeMarginPct));

    /* Sequential: full running load plus the starting kick of the worst single
       motor, because only one thing starts at a time in a managed start-up. */
    var sequentialSurge = runTotal + (peak ? peak.extra : 0);
    var simultaneousSurge = surgeAll;

    var surgeRequirement = mode === 'sequential' ? sequentialSurge : simultaneousSurge;
    surgeRequirement = surgeRequirement * (1 + surgeMarginPct / 100);

    var requiredRun = runTotal * (1 + marginPct / 100);
    var requiredSurge = surgeRequirement;

    /* The generator has to clear both bars: its running rating must carry the
       load with headroom, and its peak rating must clear the start-up total. */
    var recommendedRun = Math.max(requiredRun, requiredSurge / SURGE_RATIO);
    var recommendedRunRounded = ceilTo(recommendedRun, 100);
    var recommendedSurge = Math.max(requiredSurge, recommendedRunRounded * SURGE_RATIO);
    var recommendedSurgeRounded = ceilTo(recommendedSurge, 100);

    var outlet = outletFor(recommendedRunRounded);
    var notes = [];

    if (mode === 'sequential') {
      notes.push('Start the big motors one at a time — let the fridge settle before the well pump kicks in. If everything can restart on its own after an outage, switch to simultaneous starting.');
    } else {
      notes.push('Simultaneous sizing assumes every compressor and pump can restart together, which happens after an outage when all the thermostats call at once. It is the safe assumption for an unattended install.');
    }

    if (peak && peak.extra >= runTotal) {
      notes.push('One appliance — ' + peak.name + ' — accounts for more starting surge than the entire running load of the rest. A soft-start kit or a hard-start capacitor on it is usually cheaper than a bigger generator.');
    }

    var bigLoad = null;
    var circuitLimitW = 2400 * CONTINUOUS; /* 20 A × 120 V × 80 percent */
    for (var j = 0; j < loads.length; j++) {
      if (loads[j].run > circuitLimitW && (!bigLoad || loads[j].run > bigLoad.run)) bigLoad = loads[j];
    }
    if (bigLoad) {
      notes.push(bigLoad.name + ' alone draws ' + Math.round(bigLoad.run) + ' W, which is more than a 120 V 20 A circuit can supply continuously (' + circuitLimitW + ' W). It needs a 240 V feed or a dedicated circuit.');
    }

    if (outlet.key === 'over') {
      notes.push('Above 12 kW the answer is a permanently installed standby generator with an automatic transfer switch, not a portable unit and extension cords.');
    } else if (outlet.rated >= 7200) {
      notes.push('A 240 V inlet means a transfer switch or panel interlock and a cord rated for the full current. Do not backfeed a dryer outlet.');
    } else {
      notes.push('At this size, cord-and-plug connection to a transfer switch or a set of 12-gauge extension cords is enough — but keep each cord on its own circuit and under 25 m.');
    }

    var genClass;
    if (recommendedRunRounded <= 1000) genClass = 'a 1,000 W class inverter generator';
    else if (recommendedRunRounded <= 1700) genClass = 'a 1,600 W class inverter generator';
    else if (recommendedRunRounded <= 2300) genClass = 'a 2,200 W class inverter generator';
    else if (recommendedRunRounded <= 3600) genClass = 'a 3,500 W class inverter generator';
    else if (recommendedRunRounded <= 5200) genClass = 'a 5,000 W class portable generator';
    else if (recommendedRunRounded <= 7600) genClass = 'a 7,500 W class portable generator';
    else if (recommendedRunRounded <= 10500) genClass = 'a 10,000 W class portable generator';
    else genClass = 'a home standby generator';

    return {
      loads: loads,
      count: loads.length,
      mode: mode,
      runTotal: runTotal,
      surgeAll: surgeAll,
      surgeExtra: surgeExtra,
      peak: peak,
      sequentialSurge: sequentialSurge,
      simultaneousSurge: simultaneousSurge,
      surgeRequirement: surgeRequirement,
      marginPct: marginPct,
      surgeMarginPct: surgeMarginPct,
      requiredRun: requiredRun,
      requiredSurge: requiredSurge,
      recommendedRun: recommendedRun,
      recommendedRunRounded: recommendedRunRounded,
      recommendedSurge: recommendedSurgeRounded,
      surgeRatio: SURGE_RATIO,
      outlet: outlet,
      genClass: genClass,
      notes: notes,
      /* How much of a 20 A 120 V household circuit the running load eats. */
      circuits20a: runTotal / (2400 * CONTINUOUS),
      round: round
    };
  }

  return {
    compute: compute,
    presetOf: presetOf,
    outletFor: outletFor,
    num: num,
    round: round,
    PRESETS: PRESETS,
    OUTLETS: OUTLETS,
    CONTINUOUS: CONTINUOUS,
    SURGE_RATIO: SURGE_RATIO
  };
});
