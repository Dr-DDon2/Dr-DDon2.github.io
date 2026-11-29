/* RV / trailer towing, tongue weight and payload checker — pure calculation engine.
   Works in the browser (window.TowingCalc) and in Node / quickjs (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TowingCalc = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var KG = 2.2046226;

  /* A weight-distribution head and spring bars are themselves payload — about
     90 lb on a 10,000 lb setup. Default is editable on the page. */
  var WDH_WEIGHT = 90;

  var TONGUE_MIN = 10;
  var TONGUE_MAX = 15;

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

  function status(value, limit) {
    if (!(limit > 0)) return 'unknown';
    if (value > limit) return 'over';
    if (value > limit * 0.9) return 'caution';
    return 'ok';
  }

  /**
   * compute(input) — all weights in the unit named by `units` ('lb' | 'kg').
   * {
   *   units,
   *   payloadCapacity, maxTowing, hitchLimit, hitchLimitWDH,
   *   passengers, vehicleCargo,
   *   trailerWeight, weightBasis: 'gvwr' | 'measured',
   *   tongueMode: 'ratio' | 'measured', tonguePct, tongueWeight,
   *   wdh: bool, wdhWeight
   * }
   */
  function compute(input) {
    var i = input || {};
    var units = String(i.units || 'lb').toLowerCase() === 'kg' ? 'kg' : 'lb';
    var f = units === 'kg' ? KG : 1; /* multiply a stated weight by f to get pounds */
    /* Everything is calculated in pounds because the ratings and the status
       thresholds are defined there, then converted back to the unit the page
       is showing. Without this the page printed pound values under a kg label. */
    function out(v) { return isFinite(v) ? v / f : v; }

    function w(v) {
      var n = num(v);
      return isFinite(n) ? n * f : NaN;
    }

    var payloadCapacity = w(i.payloadCapacity);
    if (!isFinite(payloadCapacity) || payloadCapacity <= 0) {
      return { error: 'Enter the vehicle\u2019s maximum payload — it is on the door jamb sticker.' };
    }
    var maxTowing = w(i.maxTowing);
    if (!isFinite(maxTowing) || maxTowing <= 0) {
      return { error: 'Enter the vehicle\u2019s maximum towing rating.' };
    }
    var hitchLimit = w(i.hitchLimit);
    if (!isFinite(hitchLimit) || hitchLimit <= 0) {
      return { error: 'Enter the hitch receiver\u2019s tongue-weight limit.' };
    }
    var hitchLimitWDH = w(i.hitchLimitWDH);
    if (!isFinite(hitchLimitWDH) || hitchLimitWDH <= 0) hitchLimitWDH = 0;

    var passengers = w(i.passengers);
    if (!isFinite(passengers) || passengers < 0) passengers = 0;
    var vehicleCargo = w(i.vehicleCargo);
    if (!isFinite(vehicleCargo) || vehicleCargo < 0) vehicleCargo = 0;

    var trailerWeight = w(i.trailerWeight);
    if (!isFinite(trailerWeight) || trailerWeight <= 0) {
      return { error: 'Enter the trailer weight — its GVWR from the sticker, or the loaded weight from a scale.' };
    }

    var wdh = !!i.wdh;
    var wdhWeight = w(i.wdhWeight);
    if (!isFinite(wdhWeight) || wdhWeight < 0) wdhWeight = WDH_WEIGHT;
    var hardware = wdh ? wdhWeight : 0;

    var tongueMode = String(i.tongueMode || 'ratio').toLowerCase() === 'measured' ? 'measured' : 'ratio';
    var tonguePct = num(i.tonguePct);
    if (!isFinite(tonguePct) || tonguePct <= 0) tonguePct = 12;
    tonguePct = Math.max(5, Math.min(25, tonguePct));

    var tongueWeight;
    if (tongueMode === 'measured') {
      tongueWeight = w(i.tongueWeight);
      if (!isFinite(tongueWeight) || tongueWeight <= 0) {
        return { error: 'Enter the tongue weight you measured on a scale, or switch to the percentage estimate.' };
      }
    } else {
      tongueWeight = trailerWeight * (tonguePct / 100);
    }
    var actualTonguePct = (tongueWeight / trailerWeight) * 100;

    var effectiveHitch = wdh && hitchLimitWDH > 0 ? hitchLimitWDH : hitchLimit;

    var payloadUsedLb = passengers + vehicleCargo + tongueWeight + hardware;
    var payloadRemainingLb = payloadCapacity - payloadUsedLb;
    var payloadPct = (payloadUsedLb / payloadCapacity) * 100;

    var towingRemaining = maxTowing - trailerWeight;
    var towingPct = (trailerWeight / maxTowing) * 100;

    var hitchPct = (tongueWeight / effectiveHitch) * 100;

    var payloadStatus = status(payloadUsedLb, payloadCapacity);
    /* A payload sitting within 5 percent of the limit has no room for a
       passenger picked up on the way, so it is called out separately. */
    if (payloadStatus === 'ok' && payloadRemainingLb < payloadCapacity * 0.05) payloadStatus = 'caution';

    var towingStatus = status(trailerWeight, maxTowing);
    var hitchStatus = status(tongueWeight, effectiveHitch);

    var tongueStatus = 'ok';
    if (actualTonguePct < TONGUE_MIN) tongueStatus = 'caution';
    else if (actualTonguePct > TONGUE_MAX) tongueStatus = actualTonguePct > 20 ? 'over' : 'caution';

    var reasons = [];
    var notes = [];

    if (payloadStatus === 'over') {
      reasons.push('Payload is over by ' + Math.round(out(payloadUsedLb - payloadCapacity)) + ' ' + units + ' — passengers, cargo and tongue weight together exceed the sticker.');
    } else if (payloadStatus === 'caution') {
      reasons.push('Payload is within 10 percent of the limit (' + Math.round(out(payloadRemainingLb)) + ' ' + units + ' left). A full tank, a passenger and a cooler will use that up.');
    }

    if (towingStatus === 'over') {
      reasons.push('The trailer is ' + Math.round(out(trailerWeight - maxTowing)) + ' ' + units + ' over the towing rating.');
    } else if (towingStatus === 'caution') {
      reasons.push('The trailer is at ' + Math.round(towingPct) + ' percent of the towing rating. Ratings assume a base vehicle, one 150 lb (68 kg) driver and no cargo.');
    }

    if (hitchStatus === 'over') {
      reasons.push('Tongue weight exceeds the receiver limit by ' + Math.round(out(tongueWeight - effectiveHitch)) + ' ' + units + (wdh && hitchLimitWDH > 0 ? ' even with the weight-distribution rating.' : '.'));
    } else if (hitchStatus === 'caution') {
      reasons.push('Tongue weight is at ' + Math.round(hitchPct) + ' percent of the receiver limit.');
    }

    if (actualTonguePct < TONGUE_MIN) {
      reasons.push('Tongue weight is only ' + round(actualTonguePct, 1) + ' percent of the trailer — under 10 percent is the classic recipe for highway sway.');
    } else if (actualTonguePct > TONGUE_MAX) {
      reasons.push('Tongue weight is ' + round(actualTonguePct, 1) + ' percent of the trailer. Above 15 percent the rear axle is carrying the difference.');
    }

    var verdict = 'pass';
    if (payloadStatus === 'over' || towingStatus === 'over' || hitchStatus === 'over' || tongueStatus === 'over') verdict = 'over';
    else if (payloadStatus === 'caution' || towingStatus === 'caution' || hitchStatus === 'caution' || tongueStatus === 'caution') verdict = 'caution';

    /* The largest trailer this vehicle can actually pull with this load: the
       tongue weight it can still carry divided by the tongue ratio, capped by
       the towing rating. */
    var ratio = tongueMode === 'measured' ? actualTonguePct / 100 : tonguePct / 100;
    var payloadLimited = (payloadCapacity - passengers - vehicleCargo - hardware) / ratio;
    if (!isFinite(payloadLimited) || payloadLimited < 0) payloadLimited = 0;
    var hitchLimited = effectiveHitch / ratio;
    var payloadCeiling = Math.min(payloadLimited, hitchLimited);
    var maxTrailer = Math.min(maxTowing, payloadCeiling);
    var limitedBy = !isFinite(maxTrailer) || maxTrailer <= 0 ? 'payload'
      : (maxTowing <= payloadCeiling ? 'towing' : 'payload');

    if (wdh) {
      notes.push('Weight distribution moves tongue weight off the rear axle and back onto the front axle and trailer axles. It does not raise the payload rating — the hitch hardware itself costs ' + Math.round(out(hardware)) + ' ' + units + ' of payload.');
    } else if (trailerWeight > 5000 * (units === 'kg' ? 1 / KG : 1) || tongueWeight > 500 * (units === 'kg' ? 1 / KG : 1)) {
      notes.push('A trailer this heavy normally wants a weight-distribution hitch with sway control. The calculator already counts the hardware weight in payload when you tick the box.');
    }

    if (towingStatus !== 'over' && payloadStatus === 'over') {
      notes.push('The trailer is inside the towing rating, but the tow vehicle is not. Move weight into the trailer behind its axles only within the tongue-weight window, or leave it at home.');
    }

    if (i.weightBasis && String(i.weightBasis).toLowerCase() === 'gvwr') {
      notes.push('Sizing against the trailer GVWR assumes it is loaded to the sticker. A scale ticket on the loaded trailer is the only number that settles it.');
    }

    return {
      units: units,
      payloadCapacity: out(payloadCapacity),
      payloadUsed: out(payloadUsedLb),
      payloadRemaining: out(payloadRemainingLb),
      payloadPct: payloadPct,
      payloadStatus: payloadStatus,
      passengers: out(passengers),
      vehicleCargo: out(vehicleCargo),
      tongueWeight: out(tongueWeight),
      tonguePct: actualTonguePct,
      tongueMode: tongueMode,
      tongueStatus: tongueStatus,
      hardware: out(hardware),
      wdh: wdh,
      hitchLimit: out(hitchLimit),
      hitchLimitWDH: out(hitchLimitWDH),
      effectiveHitch: out(effectiveHitch),
      hitchPct: hitchPct,
      hitchStatus: hitchStatus,
      maxTowing: out(maxTowing),
      trailerWeight: out(trailerWeight),
      towingRemaining: out(towingRemaining),
      towingPct: towingPct,
      towingStatus: towingStatus,
      maxTrailer: out(maxTrailer),
      payloadLimited: out(payloadLimited),
      hitchLimited: out(hitchLimited),
      limitedBy: limitedBy,
      verdict: verdict,
      reasons: reasons,
      notes: notes,
      toLb: f
    };
  }

  return {
    compute: compute,
    num: num,
    round: round,
    KG: KG,
    WDH_WEIGHT: WDH_WEIGHT,
    TONGUE_MIN: TONGUE_MIN,
    TONGUE_MAX: TONGUE_MAX
  };
});
