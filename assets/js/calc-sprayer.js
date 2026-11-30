/* Sprayer tank mix: label rate into ounces or millilitres per tank, water to
   add, area covered and tanks needed. Pure functions; usable in the browser
   (window.SprayerCalc) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SprayerCalc = api;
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

  var FLOZ_PER_GAL = 128;
  var ML_PER_FLOZ = 29.5735295625;
  var L_PER_GAL = 3.785411784;
  var SQFT_PER_ACRE = 43560;
  var SQFT_PER_HA = 107639.1042;
  var SQFT_PER_M2 = 10.76391042;

  var MODES = {
    perAcre: { label: 'fl oz per acre', unit: 'oz/ac' },
    per1000: { label: 'fl oz per 1,000 sq ft', unit: 'oz/1000' },
    perGallon: { label: 'fl oz per gallon of mix', unit: 'oz/gal' },
    ratio: { label: '1 : X dilution', unit: 'ratio' },
    mlPerL: { label: 'ml per litre', unit: 'ml/L' }
  };

  function areaToSqFt(value, unit) {
    if (unit === 'ac') return value * SQFT_PER_ACRE;
    if (unit === 'ha') return value * SQFT_PER_HA;
    if (unit === 'm2') return value * SQFT_PER_M2;
    return value; /* sq ft */
  }

  /**
   * compute(input)
   *   tankSize, tankUnit      'gal' | 'L'
   *   mode                    'perAcre' | 'per1000' | 'perGallon' | 'ratio' | 'mlPerL'
   *   rate                    the label number, in the mode's unit
   *   gpa                     gallons of spray per acre (mode perAcre)
   *   galPer1000              gallons of spray per 1,000 sq ft (mode per1000)
   *   ratioX                  the X in 1 : X (mode ratio)
   *   area, areaUnit          'ac' | 'sqft' | 'ha' | 'm2' — optional
   */
  function compute(input) {
    var i = input || {};
    var tankUnit = String(i.tankUnit || 'gal').toLowerCase() === 'l' ? 'l' : 'gal';
    var tankSize = clampMin0(num(i.tankSize, 4));
    if (!(tankSize > 0)) return { error: 'Enter the tank size — a backpack is usually 4 gal (15 L), a pull-behind 15 to 25 gal.' };
    var tankGal = tankUnit === 'l' ? tankSize / L_PER_GAL : tankSize;

    var mode = MODES[i.mode] ? i.mode : 'perAcre';
    var rate = clampMin0(num(i.rate));
    var gpa = clampMin0(num(i.gpa, 20));
    var galPer1000 = clampMin0(num(i.galPer1000, 1.5));
    var ratioX = clampMin0(num(i.ratioX, 32));

    if (mode !== 'ratio' && !(rate > 0)) {
      return { error: 'Enter the label rate — the number under “Directions for use” for your site and target weed.' };
    }
    if (mode === 'perAcre' && !(gpa > 0)) {
      return { error: 'Enter your sprayer output in gallons per acre (GPA). A 1/128 acre calibration gives it in two minutes.' };
    }
    if (mode === 'per1000' && !(galPer1000 > 0)) {
      return { error: 'Enter how many gallons of mix your sprayer puts on 1,000 sq ft — 1 to 2 gal is typical for a backpack.' };
    }
    if (mode === 'ratio' && !(ratioX > 0)) {
      return { error: 'Enter the dilution as 1 : X, for example 32 for a 1:32 mix.' };
    }

    var ozPerGal = 0;
    var mlPerL = 0;
    var coverageSqFt = null;
    var coverageBasis = '';

    if (mode === 'perAcre') {
      ozPerGal = rate / gpa;
      coverageSqFt = tankGal / gpa * SQFT_PER_ACRE;
      coverageBasis = 'gpa';
    } else if (mode === 'per1000') {
      ozPerGal = rate / galPer1000;
      coverageSqFt = tankGal / galPer1000 * 1000;
      coverageBasis = 'galPer1000';
    } else if (mode === 'perGallon') {
      ozPerGal = rate;
    } else if (mode === 'ratio') {
      ozPerGal = FLOZ_PER_GAL / (1 + ratioX);
    } else {
      mlPerL = rate;
      ozPerGal = rate * L_PER_GAL / ML_PER_FLOZ; /* 1 ml/L = 0.128 fl oz/gal */
    }

    if (mlPerL === 0) mlPerL = ozPerGal * ML_PER_FLOZ / L_PER_GAL;

    var concentrateOz = ozPerGal * tankGal;
    var concentrateMl = concentrateOz * ML_PER_FLOZ;
    if (concentrateOz > tankGal * FLOZ_PER_GAL * 0.5) {
      return {
        error: 'That rate puts ' + round(concentrateOz, 1) + ' fl oz of product in a ' + tankSize + ' ' +
          tankUnit + ' tank, which is more than half the mix. Check the label rate and the gallons per acre — something is off by a factor of ten.'
      };
    }

    var waterGal = tankGal - concentrateOz / FLOZ_PER_GAL;
    var waterL = waterGal * L_PER_GAL;
    var concentrationPct = concentrateOz / (tankGal * FLOZ_PER_GAL) * 100;

    var areaSqFt = 0;
    var areaGiven = false;
    if (i.area !== undefined && i.area !== null && i.area !== '' && num(i.area) > 0) {
      areaSqFt = areaToSqFt(num(i.area), i.areaUnit || 'sqft');
      areaGiven = areaSqFt > 0;
    }

    var tanksNeeded = null;
    var gallonsNeeded = null;
    var totalConcentrateOz = null;
    var lastTankGal = null;
    var lastTankConcentrateOz = null;
    var leftoverGal = null;

    if (areaGiven && coverageSqFt && coverageSqFt > 0) {
      gallonsNeeded = areaSqFt / coverageSqFt * tankGal;
      tanksNeeded = Math.ceil(gallonsNeeded / tankGal - 1e-9);
      totalConcentrateOz = ozPerGal * gallonsNeeded;
      var covered = (tanksNeeded - 1) * coverageSqFt;
      var lastSqFt = areaSqFt - covered;
      if (lastSqFt > 0) {
        lastTankGal = lastSqFt / coverageSqFt * tankGal;
        lastTankConcentrateOz = ozPerGal * lastTankGal;
      } else {
        lastTankGal = tankGal;
        lastTankConcentrateOz = concentrateOz;
      }
      leftoverGal = tanksNeeded * tankGal - gallonsNeeded;
    }

    /* Tank and water volumes read in litres when the tank was entered in litres. */
    function volText(gal, d) {
      if (d === undefined) d = 1;
      return tankUnit === 'l' ? round(gal * L_PER_GAL, d) + ' L' : round(gal, d) + ' gal';
    }

    var notes = [];
    notes.push('Mix ' + round(ozPerGal, 2) + ' fl oz per gallon of mix (' + round(mlPerL, 1) +
      ' ml per litre). That is ' + (tankUnit === 'l' ? round(concentrateOz * ML_PER_FLOZ, 0) + ' ml' :
      round(concentrateOz / FLOZ_PER_GAL, 3) + ' gal') + ' of product in a full tank.');
    if (areaGiven && tanksNeeded) {
      notes.push('For ' + round(areaSqFt / SQFT_PER_ACRE, 2) + ' acres (' + Math.round(areaSqFt) +
        ' sq ft) you need ' + volText(gallonsNeeded) + ' of mix: ' + tanksNeeded + ' tanks, the last one ' +
        volText(lastTankGal, 2) + ' with ' + round(lastTankConcentrateOz, 2) + ' fl oz of product.');
      if (leftoverGal > 0.01) {
        notes.push('Filling every tank to the top would leave ' + volText(leftoverGal, 2) +
          ' of mix over. Mix the last tank part-full instead of pouring the spare out.');
      }
    } else {
      notes.push('Enter the area you have to treat to get tanks and total product; coverage depends on your sprayer output, not on the label rate.');
    }
    if (mode === 'perAcre' || mode === 'per1000') {
      notes.push('The label rate is per area, so the tank concentration rises when your sprayer puts out less water. Walking faster does not reduce the dose — it just narrows the band and leaves streaks.');
    }
    notes.push('Half-fill with water, add the concentrate, then top up and agitate. Add surfactants last. Never mix a stronger batch to “make up for” missed spots: doubling the concentration is how lawns get burned.');

    return {
      mode: mode,
      modeLabel: MODES[mode].label,
      rate: rate,
      tankSize: tankSize,
      tankUnit: tankUnit,
      tankGal: tankGal,
      tankL: tankGal * L_PER_GAL,
      gpa: mode === 'perAcre' ? gpa : null,
      galPer1000: mode === 'per1000' ? galPer1000 : null,
      ratioX: mode === 'ratio' ? ratioX : null,
      ozPerGal: ozPerGal,
      mlPerL: mlPerL,
      concentrateOz: concentrateOz,
      concentrateMl: concentrateMl,
      concentrateCups: concentrateOz / 8,
      concentrateTbsp: concentrateOz * 2,
      waterGal: waterGal,
      waterL: waterL,
      concentrationPct: concentrationPct,
      coverageSqFt: coverageSqFt,
      coverageAcres: coverageSqFt ? coverageSqFt / SQFT_PER_ACRE : null,
      coverageBasis: coverageBasis,
      areaSqFt: areaGiven ? areaSqFt : null,
      areaAcres: areaGiven ? areaSqFt / SQFT_PER_ACRE : null,
      tanksNeeded: tanksNeeded,
      gallonsNeeded: gallonsNeeded,
      totalConcentrateOz: totalConcentrateOz,
      totalConcentrateGal: totalConcentrateOz === null ? null : totalConcentrateOz / FLOZ_PER_GAL,
      lastTankGal: lastTankGal,
      lastTankConcentrateOz: lastTankConcentrateOz,
      leftoverGal: leftoverGal,
      notes: notes,
      round: round
    };
  }

  return {
    compute: compute,
    MODES: MODES,
    FLOZ_PER_GAL: FLOZ_PER_GAL,
    SQFT_PER_ACRE: SQFT_PER_ACRE,
    round: round
  };
});
