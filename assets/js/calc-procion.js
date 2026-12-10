/* Procion MX immersion (tub) dyeing: dye powder or stock solution, water, salt
   and soda ash from the dry fabric weight and a depth of shade. Pure functions;
   usable in the browser (window.ProcionCalc) and in Node.

   The constants follow the percentage method taught in CMU 62-150 (Full
   immersion dyeing with fibre reactive dyes): dye = WOF x DOS, salt at 0.5 g per
   gram of fabric, soda ash at 0.09 g per gram, water at 20 x WOF, stock
   solutions at 4 percent. Jacquard's printed immersion table asks for more salt
   on its darkest shades and says to double the salt for a deep blue or a full
   black, which is what the deep-shade switch does here. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ProcionCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function num(v, dflt) {
    if (v === null || v === undefined || v === '') return dflt === undefined ? 0 : dflt;
    var n = Number(String(v).replace(/[,\s%]/g, ''));
    return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
  }
  function round(n, d) {
    var p = Math.pow(10, d === undefined ? 2 : d);
    return Math.round((n + Number.EPSILON) * p) / p;
  }

  var G_PER_OZ = 28.349523125;
  var G_PER_LB = 453.59237;
  var L_PER_GAL = 3.785411784;

  /* Household conversions, approximate: a level cup of table salt is about
     273 g, a level tablespoon of soda ash about 14 g. Weighing is better. */
  var SALT_G_PER_CUP = 273;
  var SODA_G_PER_TBSP = 14;

  var SALT_PER_G = 0.5;     /* grams of non-iodized salt per gram of fabric */
  var SALT_DEEP_PER_G = 1.0; /* deep blue / full black: twice the salt */
  var SODA_PER_G = 0.09;    /* grams of soda ash per gram of fabric */
  var DEEP_DOS = 4;         /* at or above this depth, extra salt is the default */
  var MAX_STOCK_PCT = 10;   /* above this most Procion powders stop dissolving */
  var DEFAULT_LIQUOR = 20;

  var PRESETS = [
    { dos: 0.5, label: 'Pastel 0.5%' },
    { dos: 1, label: 'Light 1%' },
    { dos: 2, label: 'Medium 2%' },
    { dos: 4, label: 'Dark 4%' },
    { dos: 8, label: 'Black 8%' }
  ];

  function weightToGrams(value, unit) {
    if (unit === 'oz') return value * G_PER_OZ;
    if (unit === 'lb') return value * G_PER_LB;
    return value;
  }

  function saltFactorFor(dos, deep) {
    var extra = (deep === undefined || deep === null) ? dos >= DEEP_DOS : deep === true;
    return extra ? SALT_DEEP_PER_G : SALT_PER_G;
  }

  /**
   * compute(input)
   *   weight, weightUnit   dry fabric weight; 'g' | 'oz' | 'lb'
   *   dos                  depth of shade, percent of fabric weight
   *   form                 'powder' (grams) | 'stock' (millilitres of stock)
   *   stockPct             stock solution strength, percent (1, 2, 4, 8)
   *   liquor               water : fabric ratio, 20 means 20:1
   *   deep                 true to force the doubled salt
   *   colors               optional [{name, parts}] split of the total dye
   */
  function compute(input) {
    var i = input || {};
    var unit = i.weightUnit === 'oz' || i.weightUnit === 'lb' ? i.weightUnit : 'g';
    var weight = num(i.weight);
    if (!(weight > 0)) {
      return { error: 'Enter the dry fabric weight. Every amount here is a percentage of WOF, so the weight is the one thing that cannot be guessed.' };
    }
    var weightG = weightToGrams(weight, unit);

    var dos = num(i.dos);
    if (!(dos > 0)) {
      return { error: 'Enter a depth of shade above 0%: 0.5% is pastel, 2% medium, 4% dark, 8% black.' };
    }
    if (dos > 20) {
      return { error: 'A depth of shade above 20% is more dye than the fibre can take; the bath just stays coloured. Check the number — black is usually 6 to 10%.' };
    }

    var form = i.form === 'stock' ? 'stock' : 'powder';
    var stockPct = num(i.stockPct, 4);
    if (!(stockPct > 0)) stockPct = 4;
    if (stockPct > MAX_STOCK_PCT) {
      return { error: 'A stock solution stronger than 10% will not dissolve reliably. Use 4% for most work, 1% or 2% for pale shades.' };
    }

    var notes = [];
    var liquorGiven = i.liquor !== null && i.liquor !== undefined && String(i.liquor).trim() !== '';
    var liquor = liquorGiven ? num(i.liquor) : DEFAULT_LIQUOR;
    var liquorDefaulted = !liquorGiven;
    if (!(liquor > 0)) {
      liquor = DEFAULT_LIQUOR;
      liquorDefaulted = true;
    }
    if (liquorDefaulted) {
      notes.push('No usable liquor ratio, so the bath is built at the usual 20:1 (20 ml of water per gram of fabric).');
    } else if (liquor < 5) {
      notes.push('A ratio under 5:1 leaves the fabric cramped; it cannot move, and cramped fabric dyes blotchy.');
    } else if (liquor > 40) {
      notes.push('Above 40:1 the extra water dilutes the dye, so the shade comes out paler and needs a longer run.');
    }

    var dyeG = weightG * dos / 100;
    var stockMl = dyeG / (stockPct / 100);
    var waterMl = weightG * liquor;
    var waterL = waterMl / 1000;
    var waterGal = waterL / L_PER_GAL;

    /* An explicit tick or untick wins; without one the shade decides, so a black
       typed straight into the box still gets the extra salt. */
    var saltExtra = i.deep === undefined || i.deep === null
      ? dos >= DEEP_DOS
      : i.deep === true;
    var saltFactor = saltFactorFor(dos, saltExtra);
    var saltG = weightG * saltFactor;
    var sodaG = weightG * SODA_PER_G;

    /* The stock solution is mostly water, so it counts toward the bath. */
    var stockCounts = form === 'stock';
    var plainWaterMl = Math.max(0, waterMl - (stockCounts ? stockMl : 0));

    if (stockCounts && stockMl > waterMl) {
      notes.push('The stock solution alone is larger than the whole bath at ' + liquor + ':1. Use a stronger stock, or a wetter bath.');
    }
    if (dos > 10) {
      notes.push('Above 10% depth the fibre is close to saturated; the extra dye mostly stays in the bath.');
    }
    if (dos >= 6) {
      notes.push('Black and turquoise are weaker than other Procion colours: expect a longer run and check the result on a swatch.');
    }
    if (saltExtra && dos < DEEP_DOS) {
      notes.push('Extra salt is on with a shade under 4% because the box is ticked — that is the usual setting for turquoise and deep blue.');
    }

    var raw = Array.isArray(i.colors) ? i.colors : [];
    var colors = [];
    var totalParts = 0;
    for (var k = 0; k < raw.length; k++) {
      var parts = num(raw[k] && raw[k].parts);
      if (parts > 0) totalParts += parts;
    }
    for (var j = 0; j < raw.length; j++) {
      var p = num(raw[j] && raw[j].parts);
      if (!(p > 0)) continue;
      var share = p / totalParts;
      var grams = dyeG * share;
      colors.push({
        name: String((raw[j] && raw[j].name) || '').trim() || 'Colour ' + (colors.length + 1),
        parts: p,
        sharePct: share * 100,
        grams: grams,
        ml: grams / (stockPct / 100)
      });
    }
    if (!colors.length) {
      colors.push({ name: 'Dye', parts: 1, sharePct: 100, grams: dyeG, ml: stockMl });
    }

    return {
      weightG: weightG,
      dos: dos,
      form: form,
      stockPct: stockPct,
      dyeG: dyeG,
      stockMl: stockMl,
      liquor: liquor,
      liquorDefaulted: liquorDefaulted,
      waterMl: waterMl,
      waterL: waterL,
      waterGal: waterGal,
      plainWaterMl: plainWaterMl,
      plainWaterL: plainWaterMl / 1000,
      saltExtra: saltExtra,
      saltFactor: saltFactor,
      saltG: saltG,
      saltCups: saltG / SALT_G_PER_CUP,
      sodaG: sodaG,
      sodaTbsp: sodaG / SODA_G_PER_TBSP,
      colors: colors,
      notes: notes
    };
  }

  return {
    compute: compute,
    weightToGrams: weightToGrams,
    saltFactorFor: saltFactorFor,
    PRESETS: PRESETS,
    SALT_PER_G: SALT_PER_G,
    SALT_DEEP_PER_G: SALT_DEEP_PER_G,
    SODA_PER_G: SODA_PER_G,
    DEEP_DOS: DEEP_DOS,
    DEFAULT_LIQUOR: DEFAULT_LIQUOR,
    SALT_G_PER_CUP: SALT_G_PER_CUP,
    SODA_G_PER_TBSP: SODA_G_PER_TBSP,
    round: round
  };
});
