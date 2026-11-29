(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ToolbenchGear = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  // Preview only. There is deliberately no retailer URL or tracking-tag renderer.
  var config = Object.freeze({ enabled: true, affiliateEnabled: false, amazonTag: '' });
  var number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  var fmt = function (n) { return number.format(n); };
  var pos = function (n) { return Number.isFinite(n) && n > 0; };
  var card = function (title, spec, detail) { return { title: title, spec: spec, detail: detail }; };
  var materials = {
    pla: ['PLA', 'Check nozzle temperature and spool fit. A dry box can help if the spool has absorbed moisture.'],
    petg: ['PETG', 'Compare dryers with a PETG setting. Follow the filament and spool temperature limits.'],
    abs: ['ABS', 'Check printer enclosure and ventilation requirements first; a dryer is not a substitute.'],
    tpu: ['TPU', 'Compare a dry-feed setup and check whether your printer can feed the selected hardness.']
  };
  var rules = {
    generator: function (r) {
      var run = r.recommendedRunRounded, peak = r.recommendedSurge;
      if (!pos(run) || !pos(peak) || peak < run) return null;
      var tier = run <= 3500 ? 'Portable inverter models' : run <= 7500 ? 'Larger portable models' : 'Home backup planning';
      return card(tier, 'At least ' + fmt(run) + ' W running and ' + fmt(peak) + ' W starting.',
        'Check both ratings on the fuel you will use. Wattage alone does not establish outlet or transfer equipment compatibility.');
    },
    battery: function (r) {
      if (![12, 12.8, 24, 25.6, 48, 51.2].includes(r.voltage) || !pos(r.ahForTarget) || !pos(r.loadCurrent) || !pos(r.targetHours)) return null;
      return card('Battery bank and monitor', r.voltage + ' V, at least ' + fmt(Math.ceil(r.ahForTarget)) + ' Ah for ' + fmt(r.targetHours) + ' h (' + r.chemistryLabel + ').',
        'Estimated operating draw: ' + fmt(r.loadCurrent) + ' A. Check peak current, charging profile, bank layout and monitor ratings separately.');
    },
    dc: function (r) {
      if (r.adequate !== true || !pos(r.fuse) || !/^(?:\d{1,2}|[1-4]\/0)$/.test(String(r.awg)) || !['cu', 'al'].includes(r.conductor)) return null;
      return card('Cable and DC fuse components', r.awg + ' AWG ' + (r.conductor === 'al' ? 'aluminium' : 'copper') + ' · ' + fmt(r.fuse) + ' A calculator fuse estimate.',
        'Check terminal material and size, DC voltage and interrupt ratings, equipment instructions and installation rules. This is not circuit approval.');
    },
    pool: function (r) {
      if (!pos(r.volumeGal) || !r.fc || !Number.isFinite(r.fc.delta) || !r.ph || !r.ta ||
          (r.ph.blocked && !r.ph.needsDemandTest) ||
          (r.ta.blocked && !(r.ta.dose && r.ta.dose.requiresTest))) return null;
      var demand = r.ph.needsDemandTest || (r.ta.dose && r.ta.dose.requiresTest);
      return card(demand ? 'Water test kit with demand-test support' : 'Free chlorine and pH test kit',
        fmt(r.volumeGal) + ' US gal · ' + (r.fc.delta > 0 ? 'verify free chlorine before adjustment.' : 'chlorine is at or above the calculator target.'),
        demand ? 'Use the kit or a pool professional to confirm demand before any pH or alkalinity-lowering treatment. No acid or base amount is recommended.'
          : 'Check that its measurement range fits your readings. Compare test kits, not chemicals; do not infer a dose from pool size alone.');
    },
    print: function (r, material) {
      if (!pos(r.spoolGramsUsed) || !pos(r.spoolWeightG)) return null;
      var m = Object.prototype.hasOwnProperty.call(materials, material) ? materials[material] : null;
      return card(m ? m[0] + ' spool and storage' : 'Filament spool and storage',
        'Budget about ' + fmt(Math.ceil(r.spoolGramsUsed)) + ' g including the calculator failure allowance.',
        (m ? m[1] : 'Select a filament to see material-specific checks.') + ' Confirm diameter and spool dimensions before choosing supplies.');
    },
    seller: function (r, market) {
      if (!pos(r.revenue) || !Number.isFinite(r.netProfit)) return null;
      var label = market === 'etsy' ? 'Etsy' : market === 'tiktok' ? 'TikTok Shop' : 'your marketplace';
      return card('Shipping labels and packing supplies', 'Verify label dimensions and format in ' + label + ' and with your carrier.',
        r.netProfit <= 0 ? 'This order is at or below break-even before any new equipment costs. Check fulfilment costs before buying equipment.'
          : 'Compare printer compatibility, per-label cost and packing sizes. Include those costs in your margin check.');
    }
  };
  function recommend(tool, result, context) {
    if (!config.enabled || !result || result.error || !Object.prototype.hasOwnProperty.call(rules, tool)) return null;
    return rules[tool](result, context);
  }
  function render(tool, result, context) {
    if (typeof document === 'undefined') return;
    var box = document.getElementById('tb-gear-guide');
    if (!box) return;
    var next = recommend(tool, result, context);
    var values = next ? [next.title, next.spec, next.detail] : ['', '', ''];
    ['tb-gear-title', 'tb-gear-spec', 'tb-gear-detail'].forEach(function (id, index) {
      var node = document.getElementById(id);
      if (node.textContent !== values[index]) node.textContent = values[index];
    });
    box.hidden = !next;
  }
  return Object.freeze({ config: config, recommend: recommend, render: render });
});
