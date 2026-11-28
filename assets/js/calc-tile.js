/* Tile count, boxes, thinset and grout for a floor or wall.
   Pure functions; usable in the browser (window.TileCalc) and in Node. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TileCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  function num(v, dflt) {
    if (v === null || v === undefined || v === '') return dflt === undefined ? 0 : dflt;
    var n = Number(String(v).replace(/[,\s$%"]/g, ''));
    return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
  }
  function clampMin0(n) { return n < 0 ? 0 : n; }
  function round(n, d) {
    var p = Math.pow(10, d === undefined ? 2 : d);
    return Math.round((n + Number.EPSILON) * p) / p;
  }

  var FT_PER_M = 3.280839895;
  var SQFT_PER_M2 = 10.76391042;

  /* Typical thinset consumption for a square- or V-notch trowel, in pounds of
     dry powder per square foot of tile. Each figure is the coverage a 50 lb bag
     of modified thinset claims for that trowel (60, 80, 50, 35 sq ft), and the
     bag in your hand may differ — the page lets you type its number. */
  var NOTCH = {
    'v316': { label: '5/16 in V-notch', lbPerSqFt: 0.63, note: 'small wall tile, mosaics and backsplash' },
    'q14': { label: '1/4 × 1/4 in square', lbPerSqFt: 0.83, note: 'tile up to about 8 in' },
    'q38': { label: '1/4 × 3/8 in square', lbPerSqFt: 1.0, note: 'tile 8 to 16 in' },
    'q12': { label: '1/2 × 1/2 in square', lbPerSqFt: 1.43, note: 'large-format tile, 16 in and up' }
  };

  /* Dry grout weighs about 100 lb per cubic foot (1.6 g/cm³) once mixed, which
     is the density the manufacturer formulas assume. */
  var GROUT_LB_PER_CUFT = 100;

  var LAYOUT = {
    straight: { label: 'Straight lay', wastePct: 10 },
    offset: { label: 'Brick / offset', wastePct: 10 },
    diagonal: { label: 'Diagonal', wastePct: 15 },
    herringbone: { label: 'Herringbone', wastePct: 20 }
  };

  function lenToIn(value, unit) {
    if (unit === 'cm') return value / 2.54;
    if (unit === 'mm') return value / 25.4;
    if (unit === 'ft') return value * 12;
    if (unit === 'm') return value * 39.3700787;
    return value; /* inches */
  }

  /**
   * compute(input)
   *   mode       'dims' | 'area'
   *   length, width, dimUnit  'ft' | 'm' | 'in' | 'cm'   (mode 'dims')
   *   area, areaUnit          'sqft' | 'm2'              (mode 'area')
   *   layout     'straight' | 'offset' | 'diagonal' | 'herringbone' | 'custom'
   *   wastePct   used when layout is 'custom'
   *   tileW, tileH, tileUnit  'in' | 'cm' | 'mm'
   *   tilesPerBox, boxPrice
   *   joint, jointUnit        'in' | 'mm'
   *   thickness, thickUnit    'in' | 'mm'
   *   notch      'v316' | 'q14' | 'q38' | 'q12' | 'custom'
   *   thinsetLbPerSqFt        used when notch is 'custom'
   *   thinsetBagLb, thinsetPrice
   *   groutBagLb, groutPrice
   *   surplusPct extra on the powder products (default 10)
   */
  function compute(input) {
    var i = input || {};
    var mode = i.mode === 'area' ? 'area' : 'dims';
    var layout = (i.layout === 'custom' || LAYOUT[i.layout]) ? i.layout : 'straight';
    var wastePct = layout === 'custom' ? num(i.wastePct, 10) : LAYOUT[layout].wastePct;
    if (wastePct < 0) wastePct = 0;
    if (wastePct > 60) wastePct = 60;

    var areaSqFt;
    if (mode === 'area') {
      var raw = clampMin0(num(i.area));
      if (!(raw > 0)) return { error: 'Enter the area to tile.' };
      areaSqFt = i.areaUnit === 'm2' ? raw * SQFT_PER_M2 : raw;
    } else {
      var unit = i.dimUnit || 'ft';
      var lFt = lenToIn(clampMin0(num(i.length)), unit) / 12;
      var wFt = lenToIn(clampMin0(num(i.width)), unit) / 12;
      if (!(lFt > 0) || !(wFt > 0)) return { error: 'Enter the length and the width of the surface.' };
      areaSqFt = lFt * wFt;
    }

    var tileUnit = i.tileUnit || 'in';
    var tw = lenToIn(clampMin0(num(i.tileW, 12)), tileUnit);
    var th = lenToIn(clampMin0(num(i.tileH, 12)), tileUnit);
    if (!(tw > 0) || !(th > 0)) return { error: 'Enter the tile width and height in inches or centimetres.' };
    if (tw > 60 || th > 60) return { error: 'That tile is over 5 ft across — check the unit (12 in = 30 cm).' };

    var jointUnit = i.jointUnit || 'in';
    var jointIn = lenToIn(clampMin0(num(i.joint, 0.125)), jointUnit);
    if (jointIn > 0.5) return { error: 'A joint wider than 1/2 in is usually a stone or paver joint, not a tile joint.' };

    var thickUnit = i.thickUnit || 'in';
    var thickIn = lenToIn(clampMin0(num(i.thickness, 0.375)), thickUnit);

    var perBox = Math.round(clampMin0(num(i.tilesPerBox, 10)));
    if (!(perBox > 0)) perBox = 1;

    var tileSqIn = tw * th;
    var tilesPerSqFt = 144 / tileSqIn;
    var buySqFt = areaSqFt * (1 + wastePct / 100);
    var tilesExact = buySqFt * tilesPerSqFt;
    var tiles = Math.ceil(tilesExact - 1e-9);
    var boxes = Math.ceil(tiles / perBox - 1e-9);
    var boxCoverageSqFt = perBox / tilesPerSqFt;
    var boxPrice = clampMin0(num(i.boxPrice));
    var tileCost = boxes * boxPrice;

    var notch = (i.notch === 'custom' || NOTCH[i.notch]) ? i.notch : 'q14';
    var lbPerSqFt = notch === 'custom' ? clampMin0(num(i.thinsetLbPerSqFt, 1.0)) : NOTCH[notch].lbPerSqFt;
    if (!(lbPerSqFt > 0)) lbPerSqFt = 1.0;

    var surplusPct = num(i.surplusPct, 10);
    if (surplusPct < 0) surplusPct = 0;
    if (surplusPct > 50) surplusPct = 50;

    var thinsetLb = areaSqFt * lbPerSqFt * (1 + surplusPct / 100);
    var thinsetBagLb = clampMin0(num(i.thinsetBagLb, 50));
    if (!(thinsetBagLb > 0)) thinsetBagLb = 50;
    var thinsetBags = Math.ceil(thinsetLb / thinsetBagLb - 1e-9);
    var thinsetPrice = clampMin0(num(i.thinsetPrice));
    var thinsetCost = thinsetBags * thinsetPrice;

    /* Grout: how much joint volume sits over one square foot of tile.
       Each tile owns half of every joint it touches, which is (A + B) × joint
       width × tile depth per tile, and there are 144 / (A × B) tiles per square
       foot. */
    var groutVolCuInPerSqFt = jointIn > 0 && thickIn > 0
      ? (144 / tileSqIn) * ((tw + th) * jointIn * thickIn)
      : 0;
    var groutLbPerSqFt = groutVolCuInPerSqFt / 1728 * GROUT_LB_PER_CUFT;
    var groutLb = areaSqFt * groutLbPerSqFt * (1 + surplusPct / 100);
    var groutBagLb = clampMin0(num(i.groutBagLb, 10));
    if (!(groutBagLb > 0)) groutBagLb = 10;
    var groutBags = groutLb > 0 ? Math.ceil(groutLb / groutBagLb - 1e-9) : 0;
    var groutPrice = clampMin0(num(i.groutPrice));
    var groutCost = groutBags * groutPrice;

    var notes = [];
    notes.push('Tile is sold by the box, so ' + tiles + ' tiles becomes ' + boxes + ' boxes of ' +
      perBox + ' — ' + round(boxes * boxCoverageSqFt, 1) + ' sq ft, which covers the ' +
      wastePct + ' percent for cuts and breakage.');
    if (jointIn <= 0) {
      notes.push('With no joint there is no grout to buy — that is a rectified, butt-jointed installation, and it leaves no room for tile size tolerance.');
    }
    if (jointIn > 0 && jointIn < 0.0625) {
      notes.push('Joints under 1/16 in need unsanded grout, and only rectified tile is square enough to hold them.');
    }
    if (jointIn >= 0.25) {
      notes.push('Joints of 1/4 in or wider need sanded grout; unsanded grout shrinks and cracks at that width.');
    }
    if (tw >= 15 || th >= 15) {
      notes.push('Tiles 15 in and larger need a 1/2 × 1/2 in notch and back-buttering, and the floor usually needs a flat subfloor within 1/8 in in 10 ft. The thinset figure above assumes flat coverage.');
    }
    if (lbPerSqFt > 0) {
      notes.push('Thinset coverage of ' + round(1 / lbPerSqFt, 1) + ' sq ft per pound is typical for a ' +
        (notch === 'custom' ? 'custom notch' : NOTCH[notch].label) + ' trowel. The bag in your hand prints its own number; Mapei, Custom and Laticrete all differ.');
    }
    notes.push('Grout ' + (groutLb > 0 ? round(groutLbPerSqFt, 3) + ' lb per sq ft at a ' + round(jointIn * 25.4, 1) +
      ' mm joint' : 'is zero with no joint') + '. Small tiles carry far more joint than large ones, which is why mosaic floors eat grout and 24 × 24 porcelain barely touches it.');
    notes.push('Add both powders to water, not water to powder, and let the thinset slake for the ten minutes on the bag before a second mix. Sealed grout and epoxy grout have their own coverage — use the manufacturer chart for those.');

    return {
      mode: mode,
      areaSqFt: areaSqFt,
      areaM2: areaSqFt / SQFT_PER_M2,
      layout: layout,
      layoutLabel: layout === 'custom' ? 'Custom layout' : LAYOUT[layout].label,
      wastePct: wastePct,
      buySqFt: buySqFt,
      tileW: tw,
      tileH: th,
      tileSqIn: tileSqIn,
      tilesPerSqFt: tilesPerSqFt,
      tilesExact: tilesExact,
      tiles: tiles,
      perBox: perBox,
      boxes: boxes,
      boxCoverageSqFt: boxCoverageSqFt,
      boxPrice: boxPrice,
      tileCost: tileCost,
      notch: notch,
      notchLabel: notch === 'custom' ? 'Custom coverage' : NOTCH[notch].label,
      notchNote: notch === 'custom' ? 'your own bag coverage' : NOTCH[notch].note,
      lbPerSqFt: lbPerSqFt,
      thinsetLb: thinsetLb,
      thinsetKg: thinsetLb * 0.45359237,
      thinsetBagLb: thinsetBagLb,
      thinsetBags: thinsetBags,
      thinsetPrice: thinsetPrice,
      thinsetCost: thinsetCost,
      jointIn: jointIn,
      jointMm: jointIn * 25.4,
      thickIn: thickIn,
      thickMm: thickIn * 25.4,
      surplusPct: surplusPct,
      groutVolCuInPerSqFt: groutVolCuInPerSqFt,
      groutLbPerSqFt: groutLbPerSqFt,
      groutLb: groutLb,
      groutKg: groutLb * 0.45359237,
      groutBagLb: groutBagLb,
      groutBags: groutBags,
      groutPrice: groutPrice,
      groutCost: groutCost,
      totalCost: tileCost + thinsetCost + groutCost,
      notes: notes,
      round: round
    };
  }

  return {
    compute: compute,
    NOTCH: NOTCH,
    LAYOUT: LAYOUT,
    GROUT_LB_PER_CUFT: GROUT_LB_PER_CUFT,
    round: round
  };
});
