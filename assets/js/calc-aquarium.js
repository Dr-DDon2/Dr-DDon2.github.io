/* Aquarium stocking, filtration and water-change calculator — pure calculation engine.
   Works in the browser (window.AquariumCalc) and in Node / quickjs (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AquariumCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* Freshwater species library. `size` is adult length in inches, `body` is the
     build factor used for bioload, `minGal` the smallest tank the fish should
     live in, temperatures in Fahrenheit, `school` the minimum group size. */
  var SPECIES = [
    { id: 'neon', name: 'Neon tetra', group: 'Tetra & rasbora', size: 1.5, body: 'slim', minGal: 10, temp: [72, 78], ph: [6.0, 7.2], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'cardinal', name: 'Cardinal tetra', group: 'Tetra & rasbora', size: 2, body: 'slim', minGal: 15, temp: [73, 80], ph: [5.5, 7.0], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'glowlight', name: 'Glowlight tetra', group: 'Tetra & rasbora', size: 1.5, body: 'slim', minGal: 10, temp: [72, 78], ph: [6.0, 7.0], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'rummynose', name: 'Rummy-nose tetra', group: 'Tetra & rasbora', size: 2, body: 'slim', minGal: 20, temp: [74, 80], ph: [5.5, 7.0], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'blackskirt', name: 'Black skirt tetra', group: 'Tetra & rasbora', size: 3, body: 'medium', minGal: 20, temp: [72, 82], ph: [6.0, 7.5], aggression: 'semi', school: 6, bioload: 1.1 },
    { id: 'harlequin', name: 'Harlequin rasbora', group: 'Tetra & rasbora', size: 2, body: 'slim', minGal: 10, temp: [72, 80], ph: [6.0, 7.5], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'zebra-danio', name: 'Zebra danio', group: 'Tetra & rasbora', size: 2.5, body: 'slim', minGal: 10, temp: [64, 75], ph: [6.5, 7.5], aggression: 'semi', school: 6, bioload: 1.0 },
    { id: 'cherry-barb', name: 'Cherry barb', group: 'Tetra & rasbora', size: 2, body: 'slim', minGal: 10, temp: [72, 79], ph: [6.0, 7.5], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'tiger-barb', name: 'Tiger barb', group: 'Tetra & rasbora', size: 3, body: 'medium', minGal: 20, temp: [74, 82], ph: [6.0, 7.5], aggression: 'semi', school: 6, bioload: 1.1 },
    { id: 'white-cloud', name: 'White cloud minnow', group: 'Tetra & rasbora', size: 1.5, body: 'slim', minGal: 10, temp: [64, 72], ph: [6.5, 8.0], aggression: 'peaceful', school: 6, bioload: 1.0 },
    { id: 'guppy', name: 'Guppy', group: 'Livebearers', size: 2, body: 'slim', minGal: 10, temp: [72, 82], ph: [6.8, 7.8], aggression: 'peaceful', school: 0, bioload: 1.0 },
    { id: 'platy', name: 'Platy', group: 'Livebearers', size: 2.5, body: 'medium', minGal: 15, temp: [68, 78], ph: [7.0, 8.2], aggression: 'peaceful', school: 0, bioload: 1.0 },
    { id: 'molly', name: 'Molly', group: 'Livebearers', size: 4, body: 'deep', minGal: 30, temp: [72, 82], ph: [7.0, 8.2], aggression: 'semi', school: 0, bioload: 1.3 },
    { id: 'swordtail', name: 'Swordtail', group: 'Livebearers', size: 5, body: 'medium', minGal: 30, temp: [70, 80], ph: [7.0, 8.2], aggression: 'semi', school: 0, bioload: 1.1 },
    { id: 'betta', name: 'Betta', group: 'Gourami & betta', size: 3, body: 'medium', minGal: 5, temp: [76, 82], ph: [6.5, 7.5], aggression: 'aggressive', school: 0, bioload: 1.0 },
    { id: 'dwarf-gourami', name: 'Dwarf gourami', group: 'Gourami & betta', size: 3.5, body: 'deep', minGal: 20, temp: [74, 82], ph: [6.0, 7.5], aggression: 'semi', school: 0, bioload: 1.1 },
    { id: 'honey-gourami', name: 'Honey gourami', group: 'Gourami & betta', size: 2.5, body: 'medium', minGal: 15, temp: [72, 80], ph: [6.0, 7.5], aggression: 'peaceful', school: 0, bioload: 1.0 },
    { id: 'sparkling-gourami', name: 'Sparkling gourami', group: 'Gourami & betta', size: 1.5, body: 'medium', minGal: 10, temp: [75, 82], ph: [6.0, 7.0], aggression: 'peaceful', school: 0, bioload: 0.9 },
    { id: 'angel', name: 'Angelfish', group: 'Cichlids', size: 6, body: 'deep', minGal: 30, temp: [76, 84], ph: [6.5, 7.5], aggression: 'semi', school: 0, bioload: 1.2 },
    { id: 'discus', name: 'Discus', group: 'Cichlids', size: 8, body: 'deep', minGal: 75, temp: [82, 86], ph: [6.0, 7.0], aggression: 'peaceful', school: 5, bioload: 1.4 },
    { id: 'ram', name: 'German blue ram', group: 'Cichlids', size: 2.5, body: 'medium', minGal: 20, temp: [78, 84], ph: [6.2, 7.2], aggression: 'semi', school: 0, bioload: 1.1 },
    { id: 'oscar', name: 'Oscar', group: 'Cichlids', size: 12, body: 'deep', minGal: 75, temp: [74, 82], ph: [6.5, 7.5], aggression: 'aggressive', school: 0, bioload: 1.8 },
    { id: 'ram-cichlid', name: 'Bolivian ram', group: 'Cichlids', size: 3.5, body: 'medium', minGal: 30, temp: [72, 79], ph: [6.5, 8.0], aggression: 'peaceful', school: 0, bioload: 1.1 },
    { id: 'cory', name: 'Corydoras (bronze)', group: 'Catfish & loach', size: 3, body: 'medium', minGal: 20, temp: [72, 79], ph: [6.5, 7.5], aggression: 'peaceful', school: 6, bioload: 1.1 },
    { id: 'panda-cory', name: 'Panda cory', group: 'Catfish & loach', size: 2, body: 'medium', minGal: 20, temp: [72, 79], ph: [6.5, 7.5], aggression: 'peaceful', school: 6, bioload: 1.1 },
    { id: 'oto', name: 'Otocinclus', group: 'Catfish & loach', size: 2, body: 'slim', minGal: 20, temp: [74, 82], ph: [6.5, 7.5], aggression: 'peaceful', school: 4, bioload: 0.9 },
    { id: 'BN-pleco', name: 'Bristlenose pleco', group: 'Catfish & loach', size: 5, body: 'medium', minGal: 25, temp: [70, 80], ph: [6.5, 7.5], aggression: 'peaceful', school: 0, bioload: 1.5 },
    { id: 'common-pleco', name: 'Common pleco', group: 'Catfish & loach', size: 18, body: 'deep', minGal: 75, temp: [72, 82], ph: [6.5, 7.5], aggression: 'peaceful', school: 0, bioload: 1.8 },
    { id: 'kuhli', name: 'Kuhli loach', group: 'Catfish & loach', size: 4, body: 'slim', minGal: 20, temp: [75, 82], ph: [6.0, 7.5], aggression: 'peaceful', school: 5, bioload: 1.0 },
    { id: 'clown-loach', name: 'Clown loach', group: 'Catfish & loach', size: 12, body: 'medium', minGal: 75, temp: [76, 84], ph: [6.5, 7.5], aggression: 'semi', school: 5, bioload: 1.4 },
    { id: 'rainbow-shark', name: 'Rainbow shark', group: 'Sharks & oddballs', size: 6, body: 'medium', minGal: 55, temp: [72, 82], ph: [6.5, 7.5], aggression: 'aggressive', school: 0, bioload: 1.3 },
    { id: 'redtail-shark', name: 'Red-tail shark', group: 'Sharks & oddballs', size: 6, body: 'medium', minGal: 55, temp: [72, 82], ph: [6.5, 7.5], aggression: 'aggressive', school: 0, bioload: 1.3 },
    { id: 'bala', name: 'Bala shark', group: 'Sharks & oddballs', size: 12, body: 'medium', minGal: 75, temp: [74, 82], ph: [6.5, 7.8], aggression: 'peaceful', school: 5, bioload: 1.4 },
    { id: 'silver-dollar', name: 'Silver dollar', group: 'Sharks & oddballs', size: 6, body: 'deep', minGal: 75, temp: [75, 82], ph: [6.0, 7.5], aggression: 'peaceful', school: 5, bioload: 1.3 },
    { id: 'pea-puffer', name: 'Pea puffer', group: 'Sharks & oddballs', size: 1, body: 'medium', minGal: 10, temp: [76, 82], ph: [6.5, 7.5], aggression: 'aggressive', school: 0, bioload: 0.9 },
    { id: 'fancy-goldfish', name: 'Fancy goldfish', group: 'Cold water', size: 8, body: 'deep', minGal: 30, temp: [65, 72], ph: [6.5, 8.0], aggression: 'peaceful', school: 0, bioload: 2.0 },
    { id: 'common-goldfish', name: 'Common / comet goldfish', group: 'Cold water', size: 12, body: 'deep', minGal: 75, temp: [60, 72], ph: [6.5, 8.0], aggression: 'peaceful', school: 0, bioload: 2.2 }
  ];

  var BODY = { slim: 1.0, medium: 1.3, deep: 1.7 };

  /* Nominal tanks: outside dimensions in inches, as sold in the US. */
  var TANKS = [
    { id: '2.5', name: '2.5 gallon', gal: 2.5, l: 12.25, w: 6.5, h: 8 },
    { id: '5', name: '5 gallon', gal: 5, l: 16, w: 8, h: 10 },
    { id: '10', name: '10 gallon', gal: 10, l: 20, w: 10, h: 12 },
    { id: '20h', name: '20 gallon high', gal: 20, l: 24, w: 12, h: 16 },
    { id: '20l', name: '20 gallon long', gal: 20, l: 30, w: 12, h: 12 },
    { id: '29', name: '29 gallon', gal: 29, l: 30, w: 12, h: 18 },
    { id: '40b', name: '40 gallon breeder', gal: 40, l: 36, w: 18, h: 16 },
    { id: '55', name: '55 gallon', gal: 55, l: 48, w: 13, h: 21 },
    { id: '75', name: '75 gallon', gal: 75, l: 48, w: 18, h: 21 },
    { id: '90', name: '90 gallon', gal: 90, l: 48, w: 18, h: 24 },
    { id: '125', name: '125 gallon', gal: 125, l: 72, w: 18, h: 21 }
  ];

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

  function speciesOf(id) {
    for (var i = 0; i < SPECIES.length; i++) if (SPECIES[i].id === id) return SPECIES[i];
    return null;
  }

  function tankOf(id) {
    for (var i = 0; i < TANKS.length; i++) if (TANKS[i].id === id) return TANKS[i];
    return null;
  }

  function bandOf(pct) {
    if (pct <= 40) return { key: 'roomy', label: 'Roomy', note: 'There is space for another group of small fish.' };
    if (pct <= 75) return { key: 'good', label: 'Well stocked', note: 'A comfortable stocking level with room for the fish to grow.' };
    if (pct <= 95) return { key: 'full', label: 'At capacity', note: 'Full. Only add fish after a bigger filter or more water changes.' };
    if (pct <= 115) return { key: 'over', label: 'Overstocked', note: 'Weekly large water changes and a bigger filter are now mandatory.' };
    return { key: 'heavy', label: 'Heavily overstocked', note: 'The filter cannot keep up with the waste. Remove fish or upgrade the tank.' };
  }

  /**
   * compute(input)
   * {
   *   tankMode: 'preset' | 'volume' | 'dims',
   *   tankId, gallons, liters,
   *   dims: { l, w, h }, dimUnit: 'in' | 'cm',
   *   filterGph, filterUnit: 'gph' | 'lph',
   *   species: [{ id, qty }] or [{ custom:true, name, size, body, minGal, school }]
   * }
   */
  function compute(input) {
    var i = input || {};

    /* ---- tank volume and surface area ---- */
    var gallons = NaN;
    var surfaceIn2 = NaN;
    var tankLabel = '';
    var tankMode = String(i.tankMode || 'preset').toLowerCase();
    /* Standard tanks are sold by a nominal size that is a little more than the
       outside dimensions hold, so the "minimum tank" check uses the label. */
    var nominalGal = NaN;

    function fromDims(l, w, h, unit) {
      var k = unit === 'cm' ? 1 / 2.54 : 1; /* to inches */
      var li = l * k, wi = w * k, hi = h * k;
      return { gal: (li * wi * hi) / 231, sa: li * wi, li: li, wi: wi, hi: hi };
    }

    if (tankMode === 'dims') {
      var d = i.dims || {};
      var l = num(d.l), w = num(d.w), h = num(d.h);
      if (!isFinite(l) || !isFinite(w) || !isFinite(h) || l <= 0 || w <= 0 || h <= 0) {
        return { error: 'Enter the tank length, width and height.' };
      }
      var unit = String(i.dimUnit || 'in').toLowerCase() === 'cm' ? 'cm' : 'in';
      var r = fromDims(l, w, h, unit);
      gallons = r.gal;
      surfaceIn2 = r.sa;
      tankLabel = round(l, 1) + ' × ' + round(w, 1) + ' × ' + round(h, 1) + ' ' + unit;
    } else if (tankMode === 'volume') {
      var gal = num(i.gallons);
      var lit = num(i.liters);
      if (isFinite(gal) && gal > 0) gallons = gal;
      else if (isFinite(lit) && lit > 0) gallons = lit / 3.785411784;
      if (!isFinite(gallons)) return { error: 'Enter the tank volume in gallons or litres.' };
      /* A cube is assumed when only the volume is given. */
      var sideIn = Math.pow(gallons * 231, 1 / 3);
      surfaceIn2 = sideIn * sideIn;
      tankLabel = round(gallons, 1) + ' gal (cube assumed for surface area)';
    } else {
      var t = tankOf(String(i.tankId || '20l')) || TANKS[4];
      var rr = fromDims(t.l, t.w, t.h, 'in');
      gallons = rr.gal;
      surfaceIn2 = rr.sa;
      nominalGal = t.gal;
      tankLabel = t.name;
    }

    if (gallons < 0.5) return { error: 'That tank is under half a gallon — too small to model.' };
    if (gallons > 3000) return { error: 'Above 3,000 gallons this page is the wrong tool; use a pond calculator.' };
    var liters = gallons * 3.785411784;
    var waterDepthIn = tankMode === 'dims' ? (num((i.dims || {}).h) * (String(i.dimUnit || 'in').toLowerCase() === 'cm' ? 1 / 2.54 : 1)) : (tankOf(String(i.tankId || '20l')) || TANKS[4]).h;

    /* ---- filtration ---- */
    var gph = NaN;
    if (String(i.filterUnit || 'gph').toLowerCase() === 'lph') {
      var lph = num(i.filterGph);
      if (isFinite(lph) && lph > 0) gph = lph / 3.785411784;
    } else {
      gph = num(i.filterGph);
    }
    if (!isFinite(gph) || gph < 0) gph = 0;
    var turnover = gph / gallons;
    /* Turnover credit: 4x per hour is the standard target, and the credit is
       capped at 25 percent either way so a pond pump cannot hide an
       overstocked tank. */
    var filterFactor = Math.max(0.75, Math.min(1.25, turnover / 4));

    /* ---- stocking ---- */
    var rows = [];
    var demand = 0;
    var inches = 0;
    var maxNeed = 0;
    var messy = false;
    var aggressive = [];
    var peaceful = [];
    var temps = [];
    var phs = [];
    var raw = i.species || [];

    for (var s = 0; s < raw.length; s++) {
      var entry = raw[s] || {};
      var qty = num(entry.qty);
      if (!isFinite(qty) || qty < 1) continue;
      qty = Math.floor(qty);

      var sp;
      if (entry.custom) {
        sp = {
          id: 'custom-' + s,
          name: String(entry.name || 'Custom fish'),
          size: isFinite(num(entry.size)) ? num(entry.size) : 2,
          body: BODY[entry.body] ? entry.body : 'medium',
          minGal: isFinite(num(entry.minGal)) ? num(entry.minGal) : 10,
          temp: null,
          ph: null,
          aggression: 'peaceful',
          school: isFinite(num(entry.school)) ? num(entry.school) : 0,
          bioload: isFinite(num(entry.bioload)) ? num(entry.bioload) : 1.1,
          custom: true
        };
      } else {
        sp = speciesOf(entry.id);
        if (!sp) continue;
      }

      var per = sp.size * BODY[sp.body] * sp.bioload;
      var total = per * qty;
      demand += total;
      inches += sp.size * qty;
      if (sp.bioload >= 1.4) messy = true;
      if (sp.minGal > maxNeed) maxNeed = sp.minGal;
      if (sp.aggression === 'aggressive') aggressive.push(sp.name);
      if (sp.aggression === 'peaceful') peaceful.push(sp.name);
      if (sp.temp) temps.push({ name: sp.name, lo: sp.temp[0], hi: sp.temp[1] });
      if (sp.ph) phs.push({ name: sp.name, lo: sp.ph[0], hi: sp.ph[1] });

      rows.push({
        id: sp.id,
        name: sp.name,
        qty: qty,
        size: sp.size,
        body: sp.body,
        minGal: sp.minGal,
        per: per,
        total: total,
        school: sp.school,
        aggression: sp.aggression,
        temp: sp.temp,
        ph: sp.ph,
        custom: !!sp.custom
      });
    }

    var checkGal = isFinite(nominalGal) && nominalGal > gallons ? nominalGal : gallons;
    var capacityInches = (surfaceIn2 / 12) * filterFactor;
    var stockingPct = capacityInches > 0 ? (demand / capacityInches) * 100 : 0;
    var band = bandOf(stockingPct);

    /* ---- warnings ---- */
    var warnings = [];

    for (var r2 = 0; r2 < rows.length; r2++) {
      if (rows[r2].minGal > checkGal + 0.01) {
        warnings.push({
          type: 'min-tank',
          text: rows[r2].name + ' wants at least ' + rows[r2].minGal + ' gallons; this tank is ' + round(checkGal, 1) + '.'
        });
      }
      if (rows[r2].school > 0 && rows[r2].qty < rows[r2].school) {
        warnings.push({
          type: 'schooling',
          text: rows[r2].name + ' is a schooling fish — ' + rows[r2].school + ' or more, not ' + rows[r2].qty + '.'
        });
      }
    }

    if (aggressive.length && peaceful.length) {
      warnings.push({
        type: 'aggression',
        text: aggressive.join(', ') + ' with ' + peaceful.slice(0, 3).join(', ') + (peaceful.length > 3 ? ' and others' : '') + ' — expect fin nipping or worse. Aggressive fish go in a species tank or with fish that can hold their own.'
      });
    }

    if (temps.length > 1) {
      var lo = Math.max.apply(null, temps.map(function (x) { return x.lo; }));
      var hi = Math.min.apply(null, temps.map(function (x) { return x.hi; }));
      if (lo > hi) {
        warnings.push({
          type: 'temp',
          text: 'No temperature suits the whole list: the warmest minimum is ' + lo + '°F and the coolest maximum is ' + hi + '°F.'
        });
      }
    }

    if (phs.length > 1) {
      var plo = Math.max.apply(null, phs.map(function (x) { return x.lo; }));
      var phi = Math.min.apply(null, phs.map(function (x) { return x.hi; }));
      if (plo > phi) {
        warnings.push({
          type: 'ph',
          text: 'No pH suits the whole list: the narrowest overlap runs from ' + plo.toFixed(1) + ' to ' + phi.toFixed(1) + '.'
        });
      }
    }

    if (band.key === 'over' || band.key === 'heavy') {
      warnings.push({
        type: 'overstock',
        text: 'Bioload is at ' + Math.round(stockingPct) + ' percent of the surface-area guideline. Nitrate will climb faster than a weekly change can remove it.'
      });
    }

    /* ---- filtration need ---- */
    var baseTurnover = 4;
    if (messy) baseTurnover += 2;
    if (stockingPct > 85) baseTurnover += 2;
    if (maxNeed >= 75) baseTurnover += 1;
    var requiredGph = gallons * baseTurnover;
    var filtrationStatus = gph >= requiredGph ? 'ok' : (gph >= requiredGph * 0.75 ? 'caution' : 'under');
    if (filtrationStatus === 'under') {
      warnings.push({
        type: 'filtration',
        text: 'The filter turns the tank over ' + round(turnover, 1) + ' times an hour; this stock wants about ' + baseTurnover + '× (' + Math.round(requiredGph) + ' GPH).'
      });
    }

    /* ---- water change ---- */
    var waterChangePct = Math.round(10 + stockingPct * 0.25 + (messy ? 5 : 0));
    waterChangePct = Math.max(10, Math.min(50, waterChangePct));
    var waterChangeGal = gallons * (waterChangePct / 100);

    var tempRange = null;
    if (temps.length) {
      var tlo = Math.max.apply(null, temps.map(function (x) { return x.lo; }));
      var thi = Math.min.apply(null, temps.map(function (x) { return x.hi; }));
      tempRange = { lo: tlo, hi: thi, conflict: tlo > thi };
    }
    var phRange = null;
    if (phs.length) {
      var qlo = Math.max.apply(null, phs.map(function (x) { return x.lo; }));
      var qhi = Math.min.apply(null, phs.map(function (x) { return x.hi; }));
      phRange = { lo: qlo, hi: qhi, conflict: qlo > qhi };
    }

    return {
      gallons: gallons,
      liters: liters,
      surfaceIn2: surfaceIn2,
      waterDepthIn: waterDepthIn,
      tankLabel: tankLabel,
      tankMode: tankMode,
      nominalGal: checkGal,
      gph: gph,
      turnover: turnover,
      filterFactor: filterFactor,
      requiredGph: requiredGph,
      baseTurnover: baseTurnover,
      filtrationStatus: filtrationStatus,
      capacityInches: capacityInches,
      demand: demand,
      inches: inches,
      stockingPct: stockingPct,
      band: band,
      waterChangePct: waterChangePct,
      waterChangeGal: waterChangeGal,
      rows: rows,
      speciesCount: rows.reduce(function (a, b) { return a + b.qty; }, 0),
      maxTankNeed: maxNeed,
      tempRange: tempRange,
      phRange: phRange,
      warnings: warnings,
      round: round
    };
  }

  return {
    compute: compute,
    speciesOf: speciesOf,
    tankOf: tankOf,
    bandOf: bandOf,
    num: num,
    round: round,
    SPECIES: SPECIES,
    TANKS: TANKS,
    BODY: BODY
  };
});
