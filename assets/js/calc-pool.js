/* Pool chlorine, shock, pH and alkalinity calculator — pure calculation engine.
   Works in the browser (window.PoolCalc) and in Node / quickjs (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PoolCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var GAL_PER_FT3 = 7.480519;
  var GAL_PER_M3 = 264.172052;
  var L_PER_GAL = 3.785411784;
  var MG_PER_LB = 453592.37;

  /* Liquid chlorine strengths, as percent available chlorine by weight/volume.
     10 percent is the pool-store jug, 12.5 percent the "liquid shock", 6
     percent ordinary household bleach. */
  var LIQUIDS = [
    { key: 'liquid125', label: 'Liquid chlorine 12.5%', pct: 12.5 },
    { key: 'liquid10', label: 'Liquid chlorine 10%', pct: 10 },
    { key: 'bleach6', label: 'Household bleach 6%', pct: 6 }
  ];

  var CAL_HYPO_PCT = 65;
  var DICHLOR_PCT = 56;
  /* Dichlor is half stabiliser by weight: each ppm of free chlorine it adds
     brings roughly 0.9 ppm of cyanuric acid with it. */
  var DICHLOR_CYA_PER_PPM = 0.9;

  /* TA increase estimates for the stated pure products, not a dosing plan.
     pH change needs a measured acid/base demand and a product-specific chart. */
  var BAKING_SODA_LB_PER_10PPM = 1.4;
  var SODA_ASH_LB_PER_10PPM = 0.89;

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

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  /* Volume of a pool, in US gallons. `dims` are in feet unless unit is 'm'. */
  function volume(dims) {
    var d = dims || {};
    var unit = String(d.unit || 'ft').toLowerCase() === 'm' ? 'm' : 'ft';
    var k = unit === 'm' ? GAL_PER_M3 : GAL_PER_FT3;
    var shape = String(d.shape || 'rect').toLowerCase();
    var length = num(d.length), width = num(d.width), depth = num(d.depth);
    var diameter = num(d.diameter);
    var diameter2 = num(d.diameter2);

    if (!isFinite(depth) || depth <= 0) return { error: 'Enter the average water depth.' };

    var ft3 = NaN;
    if (shape === 'round') {
      if (!isFinite(diameter) || diameter <= 0) return { error: 'Enter the pool diameter.' };
      var r = diameter / 2;
      ft3 = Math.PI * r * r * depth;
    } else if (shape === 'oval') {
      if (!isFinite(length) || length <= 0 || !isFinite(width) || width <= 0) return { error: 'Enter the long and short diameters of the oval pool.' };
      ft3 = Math.PI * (length / 2) * (width / 2) * depth;
      if (isFinite(diameter2) && diameter2 > 0) ft3 = Math.PI * (length / 2) * (diameter2 / 2) * depth;
    } else {
      if (!isFinite(length) || length <= 0 || !isFinite(width) || width <= 0) return { error: 'Enter the pool length and width.' };
      ft3 = length * width * depth;
    }

    /* For metres the product is cubic metres, which needs the m³ factor. */
    var gal = unit === 'm' ? ft3 * GAL_PER_M3 : ft3 * GAL_PER_FT3;
    return { gallons: gal, unit: unit, shape: shape, cubic: ft3 };
  }

  /* Liquid chlorine: 1 fl oz of 10% in 10,000 gal gives 0.078 ppm. General
     form: ppm = pct/100 × 1e6 × gallonsAdded / poolGallons. */
  function liquidDose(deltaPpm, poolGal, pct) {
    var gal = (deltaPpm * poolGal) / (pct * 10000);
    return {
      gallons: gal,
      flOz: gal * 128,
      ml: gal * L_PER_GAL * 1000,
      cups: (gal * 128) / 8
    };
  }

  function dryDose(deltaPpm, poolGal, pct) {
    var lb = (deltaPpm * poolGal * L_PER_GAL) / (pct / 100 * MG_PER_LB);
    return { lb: lb, oz: lb * 16 };
  }

  /**
   * compute(input)
   * {
   *   volumeMode: 'gallons' | 'liters' | 'shape',
   *   gallons, liters,
   *   dims: { shape, unit, length, width, depth, diameter, diameter2 },
   *   fc: { current, target, shock, cya },
   *   chlorine: 'liquid10' | 'liquid125' | 'bleach6' | 'calhypo' | 'dichlor',
   *   ph: { current, target },
   *   ta: { current, target }
   * }
   */
  function compute(input) {
    var i = input || {};

    /* ---- volume ---- */
    var gal = NaN;
    var volumeNote = '';
    var mode = String(i.volumeMode || 'gallons').toLowerCase();
    if (mode === 'shape') {
      var v = volume(i.dims);
      if (v.error) return { error: v.error };
      gal = v.gallons;
      volumeNote = v.unit === 'm' ? 'from metres' : 'from feet';
    } else if (mode === 'liters') {
      var lit = num(i.liters);
      if (!isFinite(lit) || lit <= 0) return { error: 'Enter the pool volume in litres.' };
      gal = lit / L_PER_GAL;
    } else {
      gal = num(i.gallons);
      if (!isFinite(gal) || gal <= 0) return { error: 'Enter the pool volume in gallons.' };
    }

    if (gal < 100) return { error: 'That is under 100 gallons — a hot tub or a spa, not a pool. Use a spa dose chart.' };
    if (gal > 1000000) return { error: 'Above a million gallons, use a commercial pool dose chart.' };
    var liters = gal * L_PER_GAL;

    var fcIn = i.fc || {};
    var currentFc = num(fcIn.current);
    if (!isFinite(currentFc) || currentFc < 0) currentFc = 0;
    var cya = num(fcIn.cya);
    if (!isFinite(cya) || cya < 0) cya = 0;
    var shock = !!fcIn.shock;

    /* Target free chlorine: the entered target normally, but in shock mode the
       SLAM level of 40 percent of CYA wins when CYA is known, because chlorine
       is buffered by stabiliser and 10 ppm would barely register. */
    var targetFc;
    var targetBasis;
    if (shock) {
      var slam = cya > 0 ? cya * 0.4 : 10;
      targetFc = Math.max(10, slam);
      targetBasis = cya > 0 ? 'SLAM level, 40% of CYA ' + round(cya, 0) : 'shock level, 10 ppm';
    } else {
      targetFc = num(fcIn.target);
      if (!isFinite(targetFc) || targetFc <= 0) {
        targetFc = cya > 0 ? Math.max(3, cya / 10) : 3;
        targetBasis = cya > 0 ? 'target from the FC/CYA ratio' : 'target free chlorine';
      } else {
        targetBasis = 'your target';
      }
    }
    targetFc = clamp(targetFc, 0.5, 60);

    var fcDelta = Math.max(0, targetFc - currentFc);

    var product = String(i.chlorine || 'liquid10');
    var liquid = null;
    for (var k = 0; k < LIQUIDS.length; k++) if (LIQUIDS[k].key === product) liquid = LIQUIDS[k];

    var calHypo = dryDose(fcDelta, gal, CAL_HYPO_PCT);
    var dichlor = dryDose(fcDelta, gal, DICHLOR_PCT);
    var cyaAdded = fcDelta * DICHLOR_CYA_PER_PPM;

    var liquids = LIQUIDS.map(function (p) {
      var dose = liquidDose(fcDelta, gal, p.pct);
      return {
        key: p.key,
        label: p.label,
        pct: p.pct,
        gallons: dose.gallons,
        flOz: dose.flOz,
        cups: dose.cups,
        ml: dose.ml,
        ppmPerGal: (p.pct * 10000) / gal
      };
    });

    var selected;
    if (product === 'calhypo') {
      selected = { key: 'calhypo', label: 'Cal-hypo 65% granular', lb: calHypo.lb, oz: calHypo.oz, unit: 'weight' };
    } else if (product === 'dichlor') {
      selected = { key: 'dichlor', label: 'Dichlor 56% granular', lb: dichlor.lb, oz: dichlor.oz, unit: 'weight', cyaAdded: cyaAdded };
    } else {
      var picked = liquids.filter(function (x) { return x.key === product; })[0] || liquids[1];
      selected = { key: picked.key, label: picked.label, gallons: picked.gallons, flOz: picked.flOz, cups: picked.cups, ml: picked.ml, unit: 'liquid' };
    }

    /* ---- pH ---- */
    var phIn = i.ph || {};
    var phCurrent = num(phIn.current);
    var phTarget = num(phIn.target);
    var taIn = i.ta || {};
    var taCurrent = num(taIn.current);
    var taTarget = num(taIn.target);
    var phUp = null;
    var phDown = null;
    var phBlocked = null;
    var phDirection = 'unknown';
    var needsDemandTest = false;
    if (!isFinite(phCurrent) || !isFinite(phTarget) ||
        phCurrent < 6.5 || phCurrent > 9.2 || phTarget < 7.0 || phTarget > 7.8) {
      phBlocked = 'Check the pH reading and enter a target from 7.0 to 7.8 for a residential pool.';
    } else if (Math.abs(phTarget - phCurrent) > 0.01) {
      phDirection = phTarget < phCurrent ? 'down' : 'up';
      needsDemandTest = true;
      phBlocked = (phDirection === 'down' ? 'Acid' : 'Base') +
        ' demand test required. Use the test kit treatment chart and the product label; no pH dose is calculated.';
    } else {
      phDirection = 'none';
    }

    /* ---- total alkalinity ---- */
    var taDose = null;
    var taBlocked = null;
    if (!isFinite(taCurrent) || !isFinite(taTarget) || taCurrent < 0 || taTarget < 0 ||
        taCurrent > 500 || taTarget > 500) {
      taBlocked = 'Alkalinity is missing or outside the model input range (0–500 ppm, not a recommended operating range). Verify the reading and target with the product guidance or a qualified pool operator.';
    } else if (Math.abs(taTarget - taCurrent) > 0.5) {
      if (taTarget > taCurrent) {
        var need = taTarget - taCurrent;
        taDose = {
          direction: 'up',
          delta: need,
          bakingSodaLb: (need / 10) * BAKING_SODA_LB_PER_10PPM * (gal / 10000),
          sodaAshLb: (need / 10) * SODA_ASH_LB_PER_10PPM * (gal / 10000)
        };
      } else {
        taDose = { direction: 'down', delta: taCurrent - taTarget, requiresTest: true };
        taBlocked = 'Acid also changes pH. Use a measured demand test, the product label and a qualified pool operator before lowering alkalinity.';
      }
    }

    /* ---- advice ---- */
    var notes = [];
    if (shock) {
      notes.push('Keep swimmers out during shock treatment. Follow the product label and retest both chlorine and pH before reopening; being below the shock target alone is not sufficient.');
    }
    if (currentFc >= targetFc && targetFc > 0) {
      notes.push('Free chlorine is already at or above the target, so no chlorine dose is shown. Test again in a few hours rather than adding more.');
    }
    if (cya > 0 && cya < 30) {
      notes.push('CYA of ' + round(cya, 0) + ' ppm is low: sunlight will burn off the chlorine in a couple of hours. 30 to 50 ppm is the usual freshwater pool target.');
    } else if (cya > 80) {
      notes.push('CYA of ' + round(cya, 0) + ' ppm is high enough that chlorine is over-stabilised. Partial drains are the only fix; adding more tablets makes it worse.');
    }
    if (product === 'dichlor') {
      notes.push('Dichlor adds about ' + round(cyaAdded, 1) + ' ppm of cyanuric acid along with the chlorine. Useful once, a problem as a daily habit.');
    }
    if (product === 'calhypo') {
      notes.push('Cal-hypo raises calcium hardness as it works. In a hard-water area it pushes the pool toward scale; check CH before using it every week.');
    }
    if (phBlocked) notes.push(phBlocked);
    if (taBlocked) notes.push(taBlocked);
    if (taDose && taDose.direction === 'up') {
      notes.push('Alkalinity increase figures are estimates for the stated products, not a combined treatment plan. Follow the label, circulate and retest before any further adjustment.');
    }
    if (taCurrent > 120) {
      notes.push('High total alkalinity can contribute to upward pH drift; confirm the readings and product guidance.');
    }

    return {
      volumeGal: gal,
      volumeL: liters,
      volumeNote: volumeNote,
      litersInput: liters,
      fc: {
        current: currentFc,
        target: targetFc,
        delta: fcDelta,
        shock: shock,
        basis: targetBasis,
        selected: selected,
        liquids: liquids,
        calHypo: calHypo,
        dichlor: dichlor,
        cyaAdded: cyaAdded
      },
      ph: {
        current: isFinite(phCurrent) ? phCurrent : null,
        target: isFinite(phTarget) ? phTarget : null,
        up: phUp,
        down: phDown,
        blocked: phBlocked,
        direction: phDirection,
        needsDemandTest: needsDemandTest
      },
      ta: {
        current: isFinite(taCurrent) ? taCurrent : null,
        target: isFinite(taTarget) ? taTarget : null,
        dose: taDose,
        blocked: taBlocked
      },
      notes: notes,
      round: round
    };
  }

  return {
    compute: compute,
    volume: volume,
    liquidDose: liquidDose,
    dryDose: dryDose,
    num: num,
    round: round,
    LIQUIDS: LIQUIDS,
    CAL_HYPO_PCT: CAL_HYPO_PCT,
    DICHLOR_PCT: DICHLOR_PCT,
    GAL_PER_FT3: GAL_PER_FT3
  };
});
