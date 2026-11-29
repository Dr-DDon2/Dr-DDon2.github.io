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

  /* Acid and base doses are chart values at a total alkalinity near 100 ppm,
     scaled with the actual alkalinity because that is what the acid consumes. */
  var MURIATIC_OZ_PER_02 = 26;      /* fl oz per 0.2 pH drop per 10,000 gal */
  var DRY_ACID_OZ_PER_02 = 10;      /* oz by weight per 0.2 pH drop per 10,000 gal */
  var SODA_ASH_OZ_PER_02 = 6;       /* oz by weight per 0.2 pH rise per 10,000 gal */
  var MURIATIC_TA_PER_GAL = 50;     /* ppm of TA removed by 1 gal per 10,000 gal */
  var DRY_ACID_TA_PER_OZ = 0.31;    /* ppm of TA removed by 1 oz per 10,000 gal */
  var BAKING_SODA_LB_PER_10PPM = 1.4;
  var SODA_ASH_LB_PER_10PPM = 0.89;

  /* pH is a logarithmic scale and the chart values are approximate, so a
     correction larger than this is split into separate additions with a
     retest in between. Pouring a full multi-step dose at once is how pools
     swing past the target and how vinyl liners and equipment get damaged. */
  var MAX_PH_STEP = 0.4;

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
    if (!isFinite(taCurrent)) taCurrent = 100;

    var phUp = null;
    var phDown = null;
    var phBlocked = null;
    if (isFinite(phCurrent) && isFinite(phTarget)) {
      if (phCurrent < 6.5 || phCurrent > 9.2) {
        phBlocked = 'A pH of ' + phCurrent + ' is outside the range this chart covers (6.5 to 9.2). Check the reading before dosing.';
      } else if (phTarget < phCurrent - 0.01) {
        var drop = phCurrent - phTarget;
        var taFactor = clamp(taCurrent / 100, 0.5, 2.2);
        var muriaticTotalOz = (drop / 0.2) * MURIATIC_OZ_PER_02 * (gal / 10000) * taFactor;
        var dryTotalOz = (drop / 0.2) * DRY_ACID_OZ_PER_02 * (gal / 10000) * taFactor;
        var steps = Math.max(1, Math.ceil(drop / MAX_PH_STEP - 1e-9));
        var stepDrop = drop / steps;
        var muriaticOz = muriaticTotalOz / steps;
        var dryOz = dryTotalOz / steps;
        /* Acid works on carbonate alkalinity, so the same dose also removes TA;
           the per-step figure is what one addition costs. */
        var taDropFromMuriatic = (muriaticOz / 128) * MURIATIC_TA_PER_GAL * (10000 / gal);
        var taDropFromDry = dryOz * DRY_ACID_TA_PER_OZ * (10000 / gal);
        phDown = {
          delta: -drop,
          taFactor: taFactor,
          steps: steps,
          stepDrop: stepDrop,
          split: steps > 1,
          muriaticOz: muriaticOz,
          muriaticTotalOz: muriaticTotalOz,
          muriaticCups: muriaticOz / 8,
          muriaticMl: muriaticOz * 29.5735,
          dryAcidOz: dryOz,
          dryAcidTotalOz: dryTotalOz,
          dryAcidLb: dryOz / 16,
          taDropMuriatic: taDropFromMuriatic,
          taDropMuriaticTotal: (muriaticTotalOz / 128) * MURIATIC_TA_PER_GAL * (10000 / gal),
          taDropDry: taDropFromDry
        };
      } else if (phTarget > phCurrent + 0.01) {
        var rise = phTarget - phCurrent;
        var sodaTotalOz = (rise / 0.2) * SODA_ASH_OZ_PER_02 * (gal / 10000);
        var upSteps = Math.max(1, Math.ceil(rise / MAX_PH_STEP - 1e-9));
        var sodaOz = sodaTotalOz / upSteps;
        /* Soda ash also lifts TA a little: 6 oz per 10,000 gal is about 4 ppm. */
        var taRise = (sodaOz / 6) * 4.2 * (10000 / gal);
        phUp = {
          delta: rise,
          steps: upSteps,
          stepRise: rise / upSteps,
          split: upSteps > 1,
          sodaOz: sodaOz,
          sodaTotalOz: sodaTotalOz,
          sodaLb: sodaOz / 16,
          taRise: taRise
        };
      }
    }

    /* ---- total alkalinity ---- */
    var taDose = null;
    if (isFinite(taCurrent) && isFinite(taTarget) && Math.abs(taTarget - taCurrent) > 0.5) {
      if (taTarget > taCurrent) {
        var need = taTarget - taCurrent;
        taDose = {
          direction: 'up',
          delta: need,
          bakingSodaLb: (need / 10) * BAKING_SODA_LB_PER_10PPM * (gal / 10000),
          sodaAshLb: (need / 10) * SODA_ASH_LB_PER_10PPM * (gal / 10000)
        };
      } else {
        var cut = taCurrent - taTarget;
        var acidGal = (cut / MURIATIC_TA_PER_GAL) * (gal / 10000);
        taDose = {
          direction: 'down',
          delta: cut,
          muriaticGal: acidGal,
          muriaticOz: acidGal * 128,
          muriaticMl: acidGal * L_PER_GAL * 1000,
          dryAcidLb: (cut / (DRY_ACID_TA_PER_OZ * 16)) * (gal / 10000)
        };
      }
    }

    /* ---- advice ---- */
    var notes = [];
    if (shock) {
      notes.push('Do not swim until free chlorine falls below the shock level — usually a day or two, and longer at a high CYA.');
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
    if (phDown) {
      if (phDown.split) {
        notes.push('That is a ' + round(phDown.delta * -1, 1) + ' pH correction, so it is split into ' + phDown.steps +
          ' doses of about ' + round(phDown.stepDrop, 2) + ' pH each. Add only the first dose (' + round(phDown.muriaticOz, 0) +
          ' fl oz of muriatic acid) at one end with the pump running, circulate for 30 minutes, retest, and only then decide whether the next dose is still needed.');
      } else {
        notes.push('Add the acid slowly at one end of the pool with the pump running, circulate for 30 minutes and retest before adding anything else.');
      }
      notes.push('Acid lowers total alkalinity with the pH: one dose costs about ' + round(phDown.taDropMuriatic, 1) + ' ppm of TA.');
    }
    if (phUp) {
      if (phUp.split) {
        notes.push('That is a ' + round(phUp.delta, 1) + ' pH correction, so it is split into ' + phUp.steps +
          ' doses of about ' + round(phUp.stepRise, 2) + ' pH each. Add only the first dose (' + round(phUp.sodaOz, 1) +
          ' oz of soda ash), circulate for an hour, retest, and repeat only if the reading still calls for it.');
      } else {
        notes.push('Soda ash lifts pH fast. Add it, let the pump run for an hour, and test again before adding more.');
      }
    }
    if (taDose && taDose.direction === 'down') {
      notes.push('Lowering alkalinity with acid also lowers pH, so the process is acid plus aeration: dose, aerate until the pH comes back up, then dose again. Do not pour acid in one go to hit a 40 ppm drop.');
    }
    if (taCurrent > 120) {
      notes.push('High total alkalinity makes the pH creep up all week. Treating the TA first usually solves the pH problem for good.');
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
        maxStep: MAX_PH_STEP
      },
      ta: {
        current: isFinite(taCurrent) ? taCurrent : null,
        target: isFinite(taTarget) ? taTarget : null,
        dose: taDose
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
    MAX_PH_STEP: MAX_PH_STEP,
    CAL_HYPO_PCT: CAL_HYPO_PCT,
    DICHLOR_PCT: DICHLOR_PCT,
    GAL_PER_FT3: GAL_PER_FT3
  };
});
