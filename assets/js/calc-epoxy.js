/* Epoxy resin volume and Part A / Part B split for tables, moulds and coatings.
   Pure functions; usable in the browser (window.EpoxyCalc) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EpoxyCalc = api;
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

  var CM_PER_IN = 2.54;
  var CM_PER_FT = 30.48;
  var ML_PER_FLOZ = 29.5735295625;
  var ML_PER_GAL = 3785.411784;
  var ML_PER_QT = 946.352946;
  var ML_PER_CUIN = 16.387064;

  /* Default densities, g/ml. Resin sits around 1.05 to 1.20 and hardener near
     0.95 to 1.05; the technical data sheet beats these every time. */
  var RHO_A = 1.10;
  var RHO_B = 0.98;

  function lenToCm(value, unit) {
    if (unit === 'in') return value * CM_PER_IN;
    if (unit === 'ft') return value * CM_PER_FT;
    if (unit === 'm') return value * 100;
    if (unit === 'mm') return value / 10;
    return value; /* cm */
  }

  function areaToCm2(value, unit) {
    if (unit === 'sqin') return value * CM_PER_IN * CM_PER_IN;
    if (unit === 'sqft') return value * CM_PER_FT * CM_PER_FT;
    if (unit === 'sqm') return value * 100 * 100;
    return value; /* sq cm */
  }

  function kitToMl(value, unit) {
    if (unit === 'gal') return value * ML_PER_GAL;
    if (unit === 'qt') return value * ML_PER_QT;
    if (unit === 'l') return value * 1000;
    if (unit === 'floz') return value * ML_PER_FLOZ;
    return value; /* ml */
  }

  /**
   * compute(input)
   *   shape      'rect' | 'round' | 'area'
   *   dimUnit    'in' | 'ft' | 'cm' | 'm'   (rectangle and round)
   *   length, width, diameter
   *   area, areaUnit   'sqin' | 'sqft' | 'sqcm' | 'sqm'  (shape 'area')
   *   depth, depthUnit 'in' | 'mm' | 'cm' | 'ft'
   *   wastePct   extra for cup residue, drips and edges (default 10)
   *   ratioA, ratioB   parts of resin and hardener
   *   basis      'volume' | 'weight'  how the label states the ratio
   *   densityA, densityB  g/ml, needed to move between volume and weight
   *   kitVolume, kitUnit, kitPrice  optional buying plan
   */
  function compute(input) {
    var i = input || {};
    var shape = i.shape === 'round' ? 'round' : (i.shape === 'area' ? 'area' : 'rect');
    var dimUnit = i.dimUnit || 'in';
    var depthUnit = i.depthUnit || 'in';
    var wastePct = num(i.wastePct, 10);
    if (wastePct < 0) wastePct = 0;
    if (wastePct > 100) wastePct = 100;

    var a = clampMin0(num(i.ratioA, 1));
    var b = clampMin0(num(i.ratioB, 1));
    if (!(a > 0) || !(b > 0)) return { error: 'Enter both parts of the mix ratio, for example 2 and 1 for a 2:1 resin.' };
    if (a + b > 2000) return { error: 'That ratio is too large to be a resin mix — check the numbers on the label.' };

    var basis = i.basis === 'weight' ? 'weight' : 'volume';
    var rhoA = num(i.densityA, RHO_A);
    var rhoB = num(i.densityB, RHO_B);
    if (!(rhoA > 0)) rhoA = RHO_A;
    if (!(rhoB > 0)) rhoB = RHO_B;

    var depthCm = lenToCm(clampMin0(num(i.depth)), depthUnit);
    if (!(depthCm > 0)) return { error: 'Enter the pour depth — 1/8 in (3 mm) for a flood coat, deeper for a casting mould.' };

    var areaCm2;
    if (shape === 'area') {
      areaCm2 = areaToCm2(clampMin0(num(i.area)), i.areaUnit || 'sqin');
      if (!(areaCm2 > 0)) return { error: 'Enter the surface area to cover.' };
    } else if (shape === 'round') {
      var dCm = lenToCm(clampMin0(num(i.diameter)), dimUnit);
      if (!(dCm > 0)) return { error: 'Enter the diameter of the round pour.' };
      areaCm2 = Math.PI * dCm * dCm / 4;
    } else {
      var lCm = lenToCm(clampMin0(num(i.length)), dimUnit);
      var wCm = lenToCm(clampMin0(num(i.width)), dimUnit);
      if (!(lCm > 0) || !(wCm > 0)) return { error: 'Enter the length and width of the piece.' };
      areaCm2 = lCm * wCm;
    }

    var bareMl = areaCm2 * depthCm;
    var totalMl = bareMl * (1 + wastePct / 100);

    var partA, partB, totalGrams, blendedDensity;
    if (basis === 'weight') {
      /* The label weighs the parts. Convert each weight part to the volume it
         occupies and take total weight over total volume — not a mass-weighted
         average of the densities, which only agrees when the densities match. */
      blendedDensity = (a + b) / (a / rhoA + b / rhoB);
      totalGrams = totalMl * blendedDensity;
      partA = { grams: totalGrams * a / (a + b) };
      partB = { grams: totalGrams * b / (a + b) };
      partA.ml = partA.grams / rhoA;
      partB.ml = partB.grams / rhoB;
    } else {
      partA = { ml: totalMl * a / (a + b) };
      partB = { ml: totalMl * b / (a + b) };
      partA.grams = partA.ml * rhoA;
      partB.grams = partB.ml * rhoB;
      totalGrams = partA.grams + partB.grams;
      blendedDensity = totalGrams / totalMl;
    }

    function pack(p) {
      return {
        ml: p.ml,
        flOz: p.ml / ML_PER_FLOZ,
        cups: p.ml / ML_PER_FLOZ / 8,
        grams: p.grams,
        ozWeight: p.grams / 28.349523125,
        lb: p.grams / 453.59237
      };
    }

    /* What the same batch looks like written the other way round — the number
       that stops a scale user from copying a volume ratio onto a scale. */
    var weightRatioA = a * rhoA;
    var weightRatioB = b * rhoB;
    var weightRatioNormalised = weightRatioA / weightRatioB;
    var volumeRatioNormalised = (a / rhoA) / (b / rhoB);

    var kitMl = 0;
    var kits = 0;
    var kitCost = 0;
    var kitPrice = clampMin0(num(i.kitPrice));
    if (i.kitVolume !== undefined && i.kitVolume !== null && i.kitVolume !== '') {
      kitMl = kitToMl(clampMin0(num(i.kitVolume)), i.kitUnit || 'gal');
      if (kitMl > 0) {
        kits = Math.ceil(totalMl / kitMl - 1e-9);
        kitCost = kits * kitPrice;
      }
    }

    var depthIn = depthCm / CM_PER_IN;
    var notes = [];
    notes.push('Total batch ' + round(totalMl / ML_PER_FLOZ, 2) + ' fl oz (' + round(totalMl, 0) +
      ' ml) including ' + wastePct + ' percent for cup residue, drips and edges.');
    if (basis === 'volume') {
      notes.push('The label states ' + a + ':' + b + ' by volume. On a scale that is about ' +
        round(weightRatioNormalised, 2) + ' parts resin to 1 part hardener by weight, because the two parts have different densities.');
    } else {
      notes.push('The label states ' + a + ':' + b + ' by weight. Measure with a scale — in cups the same mix is about ' +
        round(volumeRatioNormalised, 2) + ' parts resin to 1 part hardener by volume.');
    }
    if (depthIn > 0.5) {
      notes.push('Half an inch is deeper than most coating and tabletop resins allow in one pour. Above 1/4 to 1/2 in per layer, use a deep-pour casting resin or build the piece in layers.');
    }
    if (depthIn > 0 && depthIn < 0.03125) {
      notes.push('Under 1/32 in (0.8 mm) the pour is thinner than the resin can self-level evenly; a seal coat that thin is usually two passes.');
    }
    notes.push('Mix in one container, scrape the walls and the bottom, then pour within the working time on the label. An off-ratio batch may never cure, and adding more hardener does not speed a cure — it ruins it.');

    return {
      shape: shape,
      areaCm2: areaCm2,
      areaSqIn: areaCm2 / (CM_PER_IN * CM_PER_IN),
      areaSqFt: areaCm2 / (CM_PER_FT * CM_PER_FT),
      depthCm: depthCm,
      depthIn: depthIn,
      wastePct: wastePct,
      bareMl: bareMl,
      totalMl: totalMl,
      totalFlOz: totalMl / ML_PER_FLOZ,
      totalL: totalMl / 1000,
      totalGal: totalMl / ML_PER_GAL,
      totalCuIn: totalMl / ML_PER_CUIN,
      totalQts: totalMl / ML_PER_QT,
      totalGrams: totalGrams,
      totalLb: totalGrams / 453.59237,
      partA: pack(partA),
      partB: pack(partB),
      ratioA: a,
      ratioB: b,
      basis: basis,
      densityA: rhoA,
      densityB: rhoB,
      blendedDensity: blendedDensity,
      weightRatio: weightRatioNormalised,
      volumeRatio: volumeRatioNormalised,
      kitMl: kitMl,
      kits: kits,
      kitPrice: kitPrice,
      kitCost: kitCost,
      notes: notes,
      round: round
    };
  }

  return { compute: compute, RHO_A: RHO_A, RHO_B: RHO_B, round: round };
});
