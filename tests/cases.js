/* Calculation cases, shared by the Node runner (tests/calc.test.js) and the
   quickjs runner (tests/run_quickjs.py). No Node or browser APIs here. */
'use strict';

function runAll(Concrete, Seller, Sens, Trucking, Gravel, Cobra, Ev, Stair, Battery, Streamer, Print3D, ExifScan,
                Generator, Towing, Aquarium, Pool, DcWire, Epoxy, Tile, Sprayer, Procion,
                Chord, Seating, Grid, Signal) {
  var pass = 0;
  var fails = [];

  function ok(name, cond, detail) {
    if (cond) pass++;
    else fails.push(name + (detail ? ' — ' + detail : ''));
  }
  function near(name, actual, expected, tol) {
    var t = tol === undefined ? 0.005 : tol;
    ok(name, typeof actual === 'number' && isFinite(actual) && Math.abs(actual - expected) <= t,
      'expected ' + expected + ', got ' + actual);
  }
  function eq(name, actual, expected) {
    ok(name, actual === expected, 'expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
  }

  /* ---------------- 1. Concrete estimator ---------------- */
  var c1 = Concrete.compute({
    length: 10, lengthUnit: 'ft', width: 10, widthUnit: 'ft',
    thickness: 4, thicknessUnit: 'in', wastePct: 10, bagSize: '80', pricePerBag: 5.5
  });
  near('C1 area ft2', c1.areaFt2, 100, 0.001);
  near('C1 volume ft3', c1.volumeFt3, 33.3333, 0.001);
  near('C1 volume yd3', c1.volumeYd3, 1.23457, 0.0001);
  near('C1 volume m3', c1.volumeM3, 0.94400, 0.001);
  near('C1 total with waste ft3', c1.totalFt3, 36.6667, 0.001);
  near('C1 bagsExact', c1.bagsExact, 61.1111, 0.001);
  eq('C1 bags (80lb, ceil)', c1.bags, 62);
  near('C1 total cost', c1.totalCost, 341.0, 0.001);
  eq('C1 total weight lb', c1.totalWeightLb, 4960);
  eq('C1 bag table 60lb bags', c1.bagTable.filter(function (b) { return b.size === '60'; })[0].bags, 82);
  eq('C1 bag table 40lb bags', c1.bagTable.filter(function (b) { return b.size === '40'; })[0].bags, 123);
  near('C1 net share', c1.netShare, 1 / 1.1, 0.0001);
  near('C1 waste share', c1.wasteShare, 0.090909, 0.0001);

  var c2 = Concrete.compute({
    length: 4, lengthUnit: 'm', width: 3, widthUnit: 'm',
    thickness: 10, thicknessUnit: 'cm', wastePct: 5, bagSize: '60', pricePerBag: 4.25
  });
  near('C2 volume ft3', c2.volumeFt3, 42.3775, 0.01);
  near('C2 volume m3', c2.volumeM3, 1.20006, 0.002);
  near('C2 totalYd3', c2.totalYd3, 1.64801, 0.001);
  eq('C2 bags (60lb)', c2.bags, 99);
  near('C2 cost', c2.totalCost, 99 * 4.25, 0.001);

  var c3 = Concrete.compute({
    length: 12, lengthUnit: 'ftin', lengthInches: 6,
    width: 8, widthUnit: 'ft', thickness: 6, thicknessUnit: 'in',
    wastePct: 0, bagSize: '40', pricePerBag: 0
  });
  near('C3 length ft', c3.lengthFt, 12.5, 0.0001);
  near('C3 volume ft3', c3.volumeFt3, 50, 0.0001);
  near('C3 volume yd3', c3.volumeYd3, 1.85185, 0.0001);
  eq('C3 bags (40lb, no waste)', c3.bags, 167);
  eq('C3 cost is zero without price', c3.totalCost, 0);

  var c4 = Concrete.compute({
    length: 20, lengthUnit: 'ft', width: 12, widthUnit: 'ft',
    thickness: 4, thicknessUnit: 'in', wastePct: 0, bagSize: '80', pricePerBag: 6
  });
  near('C4 volume yd3', c4.volumeYd3, 2.96296, 0.0001);
  eq('C4 bags exact fit rounds up', c4.bags, 134);

  var c5 = Concrete.compute({
    length: 3, lengthUnit: 'm', width: 2, widthUnit: 'm',
    thickness: 4, thicknessUnit: 'in', wastePct: 0, bagSize: '80', pricePerBag: 6
  });
  near('C5 volume ft3', c5.volumeFt3, 21.5327, 0.01);
  eq('C5 bags', c5.bags, 36);

  var c6 = Concrete.compute({ length: 0, width: 5, thickness: 4, wastePct: 10 });
  ok('C6 rejects zero length', !!c6.error, JSON.stringify(c6));

  var c7 = Concrete.compute({ length: 10, width: 10, thickness: 4, wastePct: -5, bagSize: '80' });
  near('C7 negative waste treated as zero', c7.totalFt3, c7.volumeFt3, 0.0001);

  var c8 = Concrete.compute({ length: '10', width: '8', thickness: '4', wastePct: '10', bagSize: '80' });
  eq('C8 string inputs parsed', c8.bags, Math.ceil(10 * 8 * (4 / 12) * 1.1 / 0.6));

  var c9 = Concrete.compute({ length: 1, width: 1, thickness: 1, thicknessUnit: 'cm', wastePct: 0, bagSize: '80' });
  near('C9 1cm slab thickness in ft', c9.thicknessFt, 0.0328084, 0.0000005);

  /* ---------------- 2. Seller fee calculator ---------------- */
  var d = Seller.PLATFORM_DEFAULTS;
  near('S defaults Etsy txn', d.etsy.platformPct, 6.5, 0.0001);
  near('S defaults Etsy payment', d.etsy.paymentPct, 3, 0.0001);
  near('S defaults Etsy fixed', d.etsy.paymentFixed, 0.25, 0.0001);
  near('S defaults Etsy listing', d.etsy.listingFee, 0.20, 0.0001);
  near('S defaults TikTok referral', d.tiktok.platformPct, 6, 0.0001);
  near('S defaults TikTok payment pct (included in referral)', d.tiktok.paymentPct, 0, 0.0001);
  near('S defaults TikTok fixed (included)', d.tiktok.paymentFixed, 0, 0.0001);
  var t100 = Seller.compute({ platform: 'tiktok', price: 100, shippingCharged: 0, shippingCost: 0, cogs: 0 });
  near('S TikTok referral on $100 is $6.00, not $9.20', t100.platformFee, 6, 0.0001);
  near('S TikTok $100 total fees', t100.totalFees, 6, 0.0001);

  var s1 = Seller.compute({
    platform: 'etsy', price: 45, shippingCharged: 0, shippingCost: 6, cogs: 12,
    adMode: 'none', adValue: 0
  });
  near('S1 revenue', s1.revenue, 45, 0.001);
  near('S1 platform fee', s1.platformFee, 2.925, 0.0001);
  near('S1 payment fee', s1.paymentFee, 1.60, 0.0001);
  near('S1 total fees', s1.totalFees, 4.725, 0.0001);
  near('S1 net profit', s1.netProfit, 22.275, 0.0001);
  near('S1 margin %', s1.marginPct, 49.5, 0.001);

  var s2 = Seller.compute({
    platform: 'tiktok', price: 29.99, shippingCharged: 4.99, shippingCost: 6.5, cogs: 9,
    affiliatePct: 10, adMode: 'fixed', adValue: 5
  });
  near('S2 revenue', s2.revenue, 34.98, 0.001);
  near('S2 referral fee', s2.platformFee, 2.0988, 0.0001);
  near('S2 affiliate fee', s2.affiliateFee, 2.999, 0.0001);
  near('S2 payment fee (no separate line)', s2.paymentFee, 0, 0.0001);
  near('S2 ad spend fixed', s2.adSpend, 5, 0.0001);
  near('S2 net profit', s2.netProfit, 9.3822, 0.0001);
  near('S2 margin %', s2.marginPct, 26.82, 0.01);
  var s2seg = s2.segments.reduce(function (a, x) { return a + x.value; }, 0);
  near('S2 donut covers every dollar of revenue', s2seg, s2.revenue, 0.0001);
  near('S2 break-even accounts for affiliate', Seller.compute({platform:'tiktok',price:s2.breakEvenPrice,shippingCharged:4.99,shippingCost:6.5,cogs:9,affiliatePct:10,adMode:'fixed',adValue:5}).netProfit, 0, 0.01);

  var s3 = Seller.compute({
    platform: 'etsy', price: 20, shippingCharged: 5, shippingCost: 5, cogs: 10,
    offsitePct: 0, adMode: 'percent', adValue: 10
  });
  near('S3 break-even price', s3.breakEvenPrice, 14.1925, 0.001);
  var s3check = Seller.compute({
    platform: 'etsy', price: s3.breakEvenPrice, shippingCharged: 5, shippingCost: 5, cogs: 10,
    offsitePct: 0, adMode: 'percent', adValue: 10
  });
  near('S3 profit at break-even is ~0', s3check.netProfit, 0, 0.0005);

  var s4 = Seller.compute({
    platform: 'etsy', price: 30, shippingCharged: 0, shippingCost: 4, cogs: 8,
    offsitePct: 15, adMode: 'roas', adValue: 4
  });
  near('S4 offsite fee', s4.offsiteFee, 4.5, 0.0001);
  var s4cap = Seller.compute({
    platform: 'etsy', price: 1000, shippingCharged: 0, shippingCost: 0, cogs: 0,
    offsitePct: 15, adMode: 'none'
  });
  near('S4 offsite fee capped at $100 on a $1,000 order', s4cap.offsiteFee, 100, 0.0001);
  var s4capBe = Seller.compute({
    platform: 'etsy', price: 1000, shippingCharged: 0, shippingCost: 50, cogs: 900,
    offsitePct: 15, adMode: 'none'
  });
  ok('S4 capped break-even stays finite', isFinite(s4capBe.breakEvenPrice));
  ok('S4 break-even lands above the $100 cap threshold', s4capBe.breakEvenPrice > 100 / 0.15);
  near('S4 capped break-even profit is ~0', Seller.compute({
    platform: 'etsy', price: s4capBe.breakEvenPrice, shippingCharged: 0, shippingCost: 50, cogs: 900,
    offsitePct: 15, adMode: 'none'
  }).netProfit, 0, 0.02);
  near('S4 ROAS ad spend', s4.adSpend, 7.5, 0.0001);
  near('S4 net profit', s4.netProfit, 2.70, 0.0001);
  near('S4 margin %', s4.marginPct, 9.0, 0.001);

  var s5 = Seller.compute({
    platform: 'custom', platformPct: 20, paymentPct: 2.9, paymentFixed: 0.3,
    price: 25, shippingCharged: 0, shippingCost: 3, cogs: 20, adMode: 'none'
  });
  near('S5 net loss', s5.netProfit, -4.025, 0.0001);
  ok('S5 loss segment present', s5.segments.some(function (s) { return s.key === 'loss'; }));
  ok('S5 profit segment absent', !s5.segments.some(function (s) { return s.key === 'profit'; }));

  var segSum = s1.segments.reduce(function (a, s) { return a + s.pct; }, 0);
  near('S1 donut percentages sum to 100', segSum, 100, 0.0001);
  near('S1 profit segment matches profit', s1.segments.filter(function (s) { return s.key === 'profit'; })[0].value, s1.netProfit, 0.0001);

  var s6 = Seller.compute({
    platform: 'custom', platformPct: 60, paymentPct: 40, price: 20, shippingCharged: 0,
    shippingCost: 0, cogs: 0, adMode: 'none'
  });
  eq('S6 break-even impossible flagged', s6.breakEvenImpossible, true);

  var s7 = Seller.compute({
    platform: 'etsy', price: 40, shippingCharged: 20, shippingCost: 4, cogs: 5, adMode: 'none'
  });
  ok('S7 break-even not needed when shipping covers costs', s7.breakEvenPrice <= 0, String(s7.breakEvenPrice));
  ok('S7 note explains the case', s7.breakEvenNote.length > 0);

  var base = Seller.compute({
    platform: 'etsy', price: 30, shippingCharged: 0, shippingCost: 4, cogs: 10,
    adMode: 'fixed', adValue: 2
  });
  var pu = Seller.perUnit({
    platform: 'etsy', price: 30, shippingCharged: 0, shippingCost: 4, cogs: 10,
    adMode: 'fixed', adValue: 2, quantity: 3
  });
  near('S8 per-unit profit x3', pu.netProfit, base.netProfit * 3, 0.0001);


  var s10 = Seller.compute({
    platform: 'etsy', price: 20, shippingCharged: 0, shippingCost: 6, cogs: 15,
    offsitePct: 0, adMode: 'percent', adValue: 10
  });
  near('S10 loss case net profit', s10.netProfit, -5.35, 0.0001);
  near('S10 break-even price for the worked example', s10.breakEvenPrice, 26.64596, 0.001);
  var s10b = Seller.compute({
    platform: 'etsy', price: 29.99, shippingCharged: 0, shippingCost: 6, cogs: 15,
    offsitePct: 0, adMode: 'percent', adValue: 10
  });
  near('S10 price 29.99 profit', s10b.netProfit, 2.69195, 0.001);
  near('S10 price 29.99 margin', s10b.marginPct, 8.976, 0.01);

  var s9 = Seller.compute({ platform: 'etsy', price: 0, shippingCharged: 0, shippingCost: 2, cogs: 3, adMode: 'none' });
  ok('S9 zero price produces a loss, not NaN', s9.netProfit === -5.45, String(s9.netProfit));

  /* ---------------- 3. Sensitivity converter ---------------- */
  var e1 = Sens.fromSensitivity({ dpi: 800, game: 'valorant', sensitivity: 0.35 });
  near('E1 eDPI', e1.eDPI, 280, 0.0001);
  near('E1 counts/360', e1.counts360, 14693.8776, 0.01);
  near('E1 inches/360', e1.inches360, 18.36735, 0.0001);
  near('E1 cm/360', e1.cm360, 46.6521, 0.002);
  near('E1 deg per count', e1.degreesPerCount, 0.0245, 0.000001);

  var e2 = Sens.fromSensitivity({ dpi: 1600, game: 'cs2', sensitivity: 1 });
  near('E2 counts/360', e2.counts360, 16363.6364, 0.01);
  near('E2 cm/360', e2.cm360, 25.9773, 0.001);
  near('E2 eDPI', e2.eDPI, 1600, 0.0001);

  var e3 = Sens.toSensitivity({ dpi: 800, game: 'cs2', cm360: e1.cm360 });
  near('E3 Valorant->CS2 sensitivity', e3.sensitivity, 1.11362, 0.0005);
  near('E3 CS2 eDPI', e3.eDPI, 890.9, 0.5);

  var e4 = Sens.toSensitivity({ dpi: 800, game: 'ow2', cm360: 30 });
  near('E4 Overwatch 2 sens at 30 cm', e4.sensitivity, 5.77281, 0.0005);
  near('E4 eDPI', e4.eDPI, 4618.25, 0.5);
  near('E4 counts/360', e4.counts360, 9448.8189, 0.01);

  var all = Sens.convertAll(800, 34.29);
  eq('E5 convertAll covers every game', all.length, 7);
  var val = all.filter(function (g) { return g.game === 'valorant'; })[0];
  near('E5 34.29cm translates to Valorant sens', val.sensitivity, 0.47619, 0.0005);
  var csz = all.filter(function (g) { return g.game === 'cs2'; })[0];
  near('E5 same cm in CS2', Sens.fromSensitivity({ dpi: 800, game: 'cs2', sensitivity: csz.sensitivity }).cm360, 34.29, 0.001);

  eq('E6 band very high', Sens.band(12).key, 'very-high');
  eq('E6 band high', Sens.band(20).key, 'high');
  eq('E6 band balanced', Sens.band(30).key, 'balanced');
  eq('E6 band low', Sens.band(45).key, 'low');
  eq('E6 band very low', Sens.band(70).key, 'very-low');
  eq('E6 band boundary 25 goes up', Sens.band(25).key, 'balanced');
  eq('E6 band 15 boundary', Sens.band(15).key, 'high');
  near('E6 band position in range', Sens.bandPosition(30), 0.5, 0.0001);
  near('E6 band position max', Sens.bandPosition(120), 1, 0.0001);

  var e7 = Sens.fromSensitivity({ dpi: 800, game: 'valorant', sensitivity: 0 });
  ok('E7 rejects zero sensitivity', !!e7.error);
  var e8 = Sens.fromSensitivity({ dpi: 0, game: 'cs2', sensitivity: 1 });
  ok('E8 rejects zero DPI', !!e8.error);

  var e9 = Sens.fromSensitivity({ dpi: 800, game: 'fortnite', sensitivity: 2 });
  var e10 = Sens.toSensitivity({ dpi: 800, game: 'fortnite', cm360: e9.cm360 });
  near('E9 round trip Fortnite', e10.sensitivity, 2, 0.000001);

  var e11 = Sens.fromSensitivity({ dpi: 800, game: 'cs2', sensitivity: 1, yaw: 0.03 });
  near('E10 yaw override honoured', e11.counts360, 360 / (1 * 0.03), 0.0001);

  /* ---------------- 4. Trucking cost per mile ---------------- */
  var t1 = Trucking.compute({
    loadedMiles: 500, deadheadMiles: 60, rateMode: 'permile', rate: 2.40,
    brokerPct: 8, factoringPct: 3, mpg: 6.5, fuelPrice: 3.85,
    maintPerMile: 0.18, insPerMile: 0.09, fixedCost: 150, hours: 11
  });
  near('T1 total miles', t1.totalMiles, 560, 0.0001);
  near('T1 gross revenue', t1.grossRevenue, 1200, 0.0001);
  near('T1 fees 11%', t1.fees, 132, 0.0001);
  near('T1 net revenue', t1.netRevenue, 1068, 0.0001);
  near('T1 gallons', t1.gallons, 86.153846, 0.0001);
  near('T1 fuel cost', t1.fuelCost, 331.69231, 0.001);
  near('T1 operating cost', t1.totalCost, 632.89231, 0.001);
  near('T1 cost per mile', t1.costPerMile, 1.1301648, 0.0001);
  near('T1 all-in cost per mile', t1.allInCostPerMile, 1.3658791, 0.0001);
  near('T1 net profit', t1.netProfit, 435.10769, 0.001);
  near('T1 profit per mile', t1.profitPerMile, 0.776978, 0.00001);
  near('T1 revenue per mile', t1.revenuePerMile, 1.9071429, 0.0001);
  near('T1 break-even rate per loaded mile', t1.breakEvenRate, 1.4222299, 0.0001);
  near('T1 profit per hour', t1.profitPerHour, 39.5552, 0.001);
  near('T1 margin %', t1.marginPct, 40.7404, 0.001);
  near('T1 deadhead %', t1.deadheadPct, 10.714286, 0.0001);
  near('T1 fuel segment cents per mile', t1.segments[0].centsPerMile, 59.2308, 0.001);
  near('T1 segments sum to all-in cost', t1.segments.reduce(function (a, s) { return a + s.value; }, 0), t1.allInCost, 0.0001);
  near('T1 segment pct sums to 100', t1.segments.reduce(function (a, s) { return a + s.pct; }, 0), 100, 0.0001);

  var t2 = Trucking.compute({
    loadedMiles: 400, deadheadMiles: 100, rateMode: 'flat', rate: 900,
    brokerPct: 10, factoringPct: 0, mpg: 5, fuelPrice: 3.70,
    maintPerMile: 0.20, insPerMile: 0.10, fixedCost: 0
  });
  near('T2 gross flat revenue', t2.grossRevenue, 900, 0.0001);
  near('T2 operating cost', t2.totalCost, 520, 0.0001);
  near('T2 net profit', t2.netProfit, 290, 0.0001);
  near('T2 break-even flat rate', t2.breakEvenRate, 577.7778, 0.001);
  near('T2 break-even per total mile', t2.breakEvenPerTotalMile, 1.1555556, 0.0001);
  eq('T2 hours omitted gives zero per hour', t2.profitPerHour, 0);

  var t3 = Trucking.compute({ loadedMiles: 300, deadheadMiles: 0, rate: 2, mpg: 0, fuelPrice: 3.5 });
  ok('T3 zero MPG with a fuel price is rejected', !!t3.error, JSON.stringify(t3));
  var t4 = Trucking.compute({ loadedMiles: 0, deadheadMiles: 0, rate: 2 });
  ok('T4 zero miles rejected', !!t4.error);
  var t5 = Trucking.compute({ loadedMiles: 0, deadheadMiles: 80, rateMode: 'permile', rate: 3 });
  ok('T5 per-mile rate with no loaded miles rejected', !!t5.error);
  var t6 = Trucking.compute({ loadedMiles: 100, rateMode: 'permile', rate: 2, brokerPct: 60, factoringPct: 40, mpg: 6 });
  ok('T6 fees of 100% rejected', !!t6.error);
  var t7 = Trucking.compute({ loadedMiles: 100, rateMode: 'flat', rate: 500, brokerPct: 0, factoringPct: 0, mpg: 8, fuelPrice: 0, maintPerMile: 0, insPerMile: 0, fixedCost: 0 });
  near('T7 free fuel and no costs give 100% margin', t7.marginPct, 100, 0.0001);
  near('T7 break-even rate equals cost', t7.breakEvenRate, 0, 0.0001);

  /* ---------------- 5. Gravel, mulch and decking ---------------- */
  eq('G1 material table has pea gravel', Gravel.MATERIALS.peagravel.label, 'Pea gravel');
  near('G1 mulch density', Gravel.MATERIALS.mulch.tonPerYd3, 0.40, 0.0001);

  var g1 = Gravel.computeBulk({
    length: 20, lengthUnit: 'ft', width: 10, widthUnit: 'ft',
    depth: 2, depthUnit: 'in', material: 'mulch', wastePct: 5, priceMode: 'yd3', price: 38
  });
  near('G1 area', g1.areaFt2, 200, 0.0001);
  near('G1 net volume ft3', g1.volumeFt3, 33.33333, 0.001);
  near('G1 net volume yd3', g1.volumeYd3, 1.2345679, 0.0001);
  near('G1 total yd3 with 5% waste', g1.totalYd3, 1.2962963, 0.0001);
  near('G1 total ft3 with waste', g1.totalFt3, 35, 0.0001);
  near('G1 tons of mulch', g1.tons, 0.5185185, 0.0001);
  eq('G1 two cubic foot bags', g1.bags, 18);
  near('G1 cost by the yard', g1.cost, 49.2593, 0.001);
  near('G1 coverage per yard at 2 in', g1.coverageFt2PerYd3, 162, 0.0001);

  var g2 = Gravel.computeBulk({
    length: 4, lengthUnit: 'm', width: 3, widthUnit: 'm',
    depth: 5, depthUnit: 'cm', material: 'peagravel', wastePct: 0, priceMode: 'ton', price: 55
  });
  near('G2 area ft2', g2.areaFt2, 129.1669, 0.01);
  near('G2 volume ft3', g2.volumeFt3, 21.1888, 0.01);
  near('G2 volume m3', g2.totalM3, 0.60, 0.001);
  near('G2 tons', g2.tons, 1.05944, 0.001);
  near('G2 cost by the ton', g2.cost, 58.2692, 0.01);

  var g3 = Gravel.computeBulk({
    length: 10, lengthUnit: 'ft', width: 10, widthUnit: 'ft',
    depth: 4, depthUnit: 'in', material: 'crushedstone', wastePct: 10, priceMode: 'bag', price: 6
  });
  near('G3 total ft3', g3.totalFt3, 36.6667, 0.001);
  eq('G3 bags rounded up', g3.bags, 19);
  near('G3 cost by the bag', g3.cost, 114, 0.0001);

  var g4 = Gravel.computeBulk({ length: 0, lengthUnit: 'ft', width: 10, widthUnit: 'ft', depth: 2, depthUnit: 'in' });
  ok('G4 zero length rejected', !!g4.error);
  var g5 = Gravel.computeBulk({ length: 10, lengthUnit: 'ft', width: 10, widthUnit: 'ft', depth: 0.5, depthUnit: 'ft', material: 'sand' });
  near('G5 depth in feet', g5.volumeFt3, 50, 0.0001);
  var g6 = Gravel.computeBulk({ length: 12, lengthUnit: 'ftin', lengthInches: 6, width: 10, widthUnit: 'ft', depth: 3, depthUnit: 'in', material: 'topsoil' });
  near('G6 feet plus inches length', g6.lengthFt, 12.5, 0.0001);
  near('G6 volume', g6.volumeFt3, 31.25, 0.0001);
  var g7 = Gravel.computeBulk({ length: 10, lengthUnit: 'ft', width: 10, widthUnit: 'ft', depth: 0, depthUnit: 'in' });
  ok('G7 zero depth rejected', !!g7.error);

  var d1 = Gravel.computeDeck({
    length: 16, width: 12, boardWidth: 5.5, gapIn: 0.125, wastePct: 5,
    boardLengthFt: 12, joistSpacingIn: 16, pricePerBoard: 18
  });
  near('D1 pitch', d1.pitchIn, 5.625, 0.0001);
  eq('D1 board rows', d1.rows, 26);
  near('D1 surface linear feet', d1.surfaceLinearFt, 416, 0.0001);
  near('D1 linear feet with waste', d1.linearFtWithWaste, 436.8, 0.0001);
  eq('D1 boards needed', d1.boards, 37);
  near('D1 offcut', d1.offcutFt, 7.2, 0.0001);
  eq('D1 joists', d1.joistCount, 13);
  eq('D1 pieces per row', d1.piecesPerRow, 2);
  eq('D1 butt joints', d1.buttJoints, 26);
  ok('D1 joint lands on a joist', d1.jointOnJoist === true, 'expected true');
  eq('D1 screws at joists', d1.screwsAtJoists, 676);
  eq('D1 screws', d1.screws, 765);
  near('D1 board cost', d1.cost, 666, 0.0001);
  near('D1 deck area', d1.deckAreaFt2, 192, 0.0001);

  var d2 = Gravel.computeDeck({
    length: 10, width: 8, boardWidth: 3.5, gapIn: 0.125, wastePct: 0,
    boardLengthFt: 8, joistSpacingIn: 12
  });
  eq('D2 rows with 3.5 in boards', d2.rows, 27);
  eq('D2 boards at 8 ft', d2.boards, 34);
  eq('D2 joists at 12 in spacing', d2.joistCount, 11);
  eq('D2 butt joints', d2.buttJoints, 27);
  eq('D2 screws', d2.screws, 681);
  eq('D2 no price means no cost', d2.cost, 0);

  var d4 = Gravel.computeDeck({
    length: 16, width: 12, boardWidth: 5.5, gapIn: 0.125, wastePct: 5,
    boardLengthFt: 16, joistSpacingIn: 16
  });
  eq('D4 one piece per row with 16 ft stock', d4.piecesPerRow, 1);
  eq('D4 no butt joints', d4.buttJoints, 0);
  eq('D4 screws', d4.screws, 710);

  var d5 = Gravel.computeDeck({
    length: 16, width: 12, boardWidth: 5.5, gapIn: 0.125, wastePct: 5,
    boardLengthFt: 10, joistSpacingIn: 16
  });
  eq('D5 two pieces per row with 10 ft stock', d5.piecesPerRow, 2);
  eq('D5 butt joints', d5.buttJoints, 26);
  eq('D5 joint off the joist layout needs blocking', d5.jointOnJoist, false);

  var d3 = Gravel.computeDeck({ length: 10, width: 0, boardWidth: 5.5 });
  ok('D3 zero width rejected', !!d3.error);

  /* ---------------- 6. COBRA vs ACA ---------------- */
  var k1 = Cobra.compute({
    months: 6, coinsurancePct: 20,
    cobra: { premium: 720, deductible: 3000, deductibleMet: 1200, oopMax: 8500, oopSpent: 1500 },
    aca: { premium: 480, deductible: 4500, deductibleMet: 0, oopMax: 9200, oopSpent: 0 },
    low: 600, typical: 3500, high: 15000, scenario: 'typical'
  });
  near('K1 COBRA premium for 6 months', k1.cobra.premium, 4320, 0.0001);
  near('K1 COBRA deductible remaining', k1.cobra.deductibleRemaining, 1800, 0.0001);
  near('K1 COBRA coinsurance', k1.cobra.coinsurance, 340, 0.0001);
  near('K1 COBRA out of pocket', k1.cobra.outOfPocket, 2140, 0.0001);
  near('K1 COBRA total', k1.cobra.total, 6460, 0.0001);
  near('K1 ACA deductible remaining', k1.aca.deductibleRemaining, 4500, 0.0001);
  near('K1 ACA out of pocket', k1.aca.outOfPocket, 3500, 0.0001);
  near('K1 ACA total', k1.aca.total, 6380, 0.0001);
  near('K1 ACA saves 80', k1.savingsFromAca, 80, 0.0001);
  eq('K1 cheaper plan is ACA', k1.cheaper, 'aca');
  near('K1 low-use COBRA total', k1.scenarios[0].cobra.total, 4920, 0.0001);
  near('K1 low-use ACA total', k1.scenarios[0].aca.total, 3480, 0.0001);
  near('K1 high-use COBRA total', k1.scenarios[2].cobra.total, 8760, 0.0001);
  near('K1 high-use ACA total', k1.scenarios[2].aca.total, 9480, 0.0001);
  eq('K1 high use flips to COBRA', k1.scenarios[2].cheaper, 'cobra');
  eq('K1 three scenarios', k1.scenarios.length, 3);

  var k2 = Cobra.compute({
    months: 6, coinsurancePct: 20,
    cobra: { premium: 720, deductible: 3000, deductibleMet: 1200, oopMax: 5000, oopSpent: 1000 },
    aca: { premium: 480, deductible: 4500, oopMax: 9200 },
    typical: 100000, scenario: 'typical'
  });
  /* The $1,200 deductible already met is itself out-of-pocket spending, so a
     "$1,000 already paid" entry cannot leave a $4,000 cap: $5,000 − $1,200. */
  eq('K2 COBRA corrects paid below the deductible already met', k2.cobra.oopCorrected, true);
  near('K2 COBRA capped at remaining out-of-pocket maximum', k2.cobra.outOfPocket, 3800, 0.0001);
  near('K2 COBRA total with cap', k2.cobra.total, 8120, 0.0001);
  near('K2 ACA care before cap', k2.aca.careBeforeCap, 23600, 0.0001);
  near('K2 ACA capped at 9200', k2.aca.outOfPocket, 9200, 0.0001);
  eq('K2 with the cap COBRA is cheaper', k2.cheaper, 'cobra');

  var k3 = Cobra.compute({ months: 20, cobra: { premium: 700 }, aca: { premium: 400 } });
  near('K3 months clamped to 12', k3.months, 12, 0.0001);
  var k4 = Cobra.compute({ months: 0, cobra: { premium: 700 }, aca: { premium: 400 } });
  ok('K4 zero months rejected', !!k4.error);
  var k5 = Cobra.compute({ months: 3, cobra: { premium: 700 }, aca: { premium: 700 } });
  eq('K5 identical plans tie', k5.cheaper, 'tie');
  var k6 = Cobra.compute({ months: 1, coinsurancePct: 20, cobra: { premium: 600, deductible: 0, oopMax: 0 }, aca: { premium: 500, deductible: 0 }, typical: 1000 });
  near('K6 no deductible, no cap: full care cost', k6.cobra.outOfPocket, 200, 0.0001);
  near('K6 total is premium plus care', k6.cobra.total, 800, 0.0001);

  /* ---------------- 7. EV vs gas ---------------- */
  var v1 = Ev.compute({
    annualMiles: 13500, evMilesPerKwh: 3.5, homeRate: 0.16, homeSharePct: 80,
    publicRate: 0.45, gasMpg: 30, gasPrice: 3.60
  });
  near('V1 blended electricity rate', v1.blendedRate, 0.218, 0.0001);
  near('V1 EV cost per mile', v1.evCostPerMile, 0.0622857, 0.000001);
  near('V1 EV cost per 100 miles', v1.evPer100, 6.228571, 0.0001);
  near('V1 gas cost per 100 miles', v1.gasPer100, 12, 0.0001);
  near('V1 EV annual cost', v1.evAnnualCost, 840.8571, 0.001);
  near('V1 gas annual cost', v1.gasAnnualCost, 1620, 0.0001);
  near('V1 annual savings', v1.annualSavings, 779.1429, 0.001);
  near('V1 monthly savings', v1.monthlySavings, 64.9286, 0.001);
  near('V1 five-year savings', v1.totalSavings, 3895.714, 0.01);
  near('V1 savings percent of gas cost', v1.savingsPct, 48.0952, 0.001);
  near('V1 MPGe', v1.evMpge, 117.9675, 0.001);
  near('V1 kWh per year', v1.evKwhPerYear, 3857.1429, 0.001);
  near('V1 gallons of gas equivalent', v1.gallonsEquivalent, 114.435, 0.01);
  near('V1 EV bar is the full 100%', v1.evBarPct, 51.9048, 0.001);

  var v2 = Ev.compute({
    annualMiles: 12000, evMilesPerKwh: 2.8, homeRate: 0.16, homeSharePct: 0,
    publicRate: 0.45, gasMpg: 22, gasPrice: 4.00, years: 3
  });
  near('V2 all public charging uses fast rate', v2.blendedRate, 0.45, 0.0001);
  near('V2 EV cost per 100', v2.evPer100, 16.0714, 0.0001);
  near('V2 gas cost per 100', v2.gasPer100, 18.1818, 0.0001);
  near('V2 annual savings', v2.annualSavings, 253.2468, 0.001);
  near('V2 three-year savings', v2.totalSavings, 759.740, 0.01);

  var v3 = Ev.compute({ annualMiles: 0, evMilesPerKwh: 3.5, gasMpg: 30, gasPrice: 3.6 });
  ok('V3 zero miles rejected', !!v3.error);
  var v4 = Ev.compute({ annualMiles: 10000, evMilesPerKwh: 0, gasMpg: 30, gasPrice: 3.6 });
  ok('V4 zero EV efficiency rejected', !!v4.error);
  var v5 = Ev.compute({ annualMiles: 10000, evMilesPerKwh: 3.5, gasMpg: 0, gasPrice: 3.6 });
  ok('V5 zero MPG rejected', !!v5.error);
  var v6 = Ev.compute({ annualMiles: 10000, evMilesPerKwh: 3.5, homeRate: 0, homeSharePct: 100, publicRate: 0.5, gasMpg: 30, gasPrice: 3.6 });
  near('V6 free home charging means zero fuel cost', v6.evAnnualCost, 0, 0.0001);
  near('V6 savings equal the whole gas bill', v6.annualSavings, 1200, 0.0001);

  /* ---------------- 8. Stairs and roof pitch ---------------- */
  var s1 = Stair.computeStairs({
    rise: 9, riseUnit: 'ftin', riseInches: 0, riseSixteenths: 0,
    targetRiserIn: 7.5, treadDepthIn: 10.5, widthIn: 36
  });
  eq('S1 risers for a 9 ft rise', s1.risers, 14);
  near('S1 riser height', s1.riserIn, 7.714286, 0.0001);
  eq('S1 treads are one fewer than risers', s1.treads, 13);
  near('S1 total run', s1.runIn, 136.5, 0.0001);
  near('S1 stringer length', s1.stringerIn, 174.0582, 0.001);
  near('S1 stair angle', s1.angleDeg, 38.3514, 0.01);
  eq('S1 riser passes the IRC limit', s1.riserOk, true);
  eq('S1 tread passes the IRC limit', s1.treadOk, true);
  eq('S1 whole stair passes', s1.codePass, true);
  near('S1 stock length adds a foot', s1.stringerOrderIn, 186.0582, 0.001);

  var s2 = Stair.computeStairs({ rise: 100, riseUnit: 'in', targetRiserIn: 7.5, treadDepthIn: 10.5 });
  eq('S2 risers for a 100 in rise', s2.risers, 13);
  near('S2 riser height', s2.riserIn, 7.692308, 0.0001);
  near('S2 stringer', s2.stringerIn, 160.8602, 0.001);
  eq('S2 still passes', s2.codePass, true);

  var s3 = Stair.computeStairs({ rise: 96, riseUnit: 'in', targetRiserIn: 8, treadDepthIn: 10.5 });
  /* An 8 in target is clamped to 7.75. 96 ÷ 7.75 = 12.39, and 12 risers would
     be 8.00 in, so the legal answer is 13 risers at 7.38 in. */
  eq('S3 target riser clamped, 13 legal risers', s3.risers, 13);
  near('S3 riser is 7.3846 in', s3.riserIn, 7.384615, 0.0001);
  eq('S3 riser is inside the IRC limit', s3.riserOk, true);
  eq('S3 stair passes the code check', s3.codePass, true);

  var s4 = Stair.computeStairs({ rise: 9, riseUnit: 'ftin', targetRiserIn: 7.5, treadDepthIn: 9.5 });
  eq('S4 shallow tread flagged', s4.treadOk, false);
  eq('S4 fails overall', s4.codePass, false);

  var s5 = Stair.computeStairs({ rise: 2500, riseUnit: 'mm', targetRiserIn: 7.5, treadDepthIn: 10.5 });
  near('S5 mm rise converted to inches', s5.totalRiseIn, 98.4252, 0.001);
  eq('S5 risers', s5.risers, 13);
  near('S5 riser height', s5.riserIn, 7.571169, 0.0001);
  eq('S5 passes', s5.codePass, true);

  var s6 = Stair.computeStairs({ rise: 9, riseUnit: 'ftin', riseInches: 8, riseSixteenths: 8, targetRiserIn: 7.5, treadDepthIn: 10.5 });
  near('S6 feet, inches and sixteenths', s6.totalRiseIn, 116.5, 0.0001);
  eq('S6 formatted length', Stair.toFeetInches(174.0582), '14\u2032 6\u2033 1/16');
  eq('S6 feet-inches reduce the fraction', Stair.toFeetInches(136.5), '11\u2032 4\u2033 1/2');
  eq('S6 whole feet format', Stair.toFeetInches(12), '1\u2032 0\u2033');
  eq('S6 inch fraction 7.75', Stair.toInchFrac(7.75), '7 3/4');
  eq('S6 inch fraction 10.5', Stair.toInchFrac(10.5), '10 1/2');
  eq('S6 inch fraction 7.714286', Stair.toInchFrac(7.714286), '7 11/16');
  eq('S6 whole inches', Stair.toInchFrac(12), '12');

  var s7 = Stair.computeStairs({ rise: 0, riseUnit: 'in' });
  ok('S7 zero rise rejected', !!s7.error);
  var s8 = Stair.computeStairs({ rise: 300, riseUnit: 'in' });
  ok('S8 absurd rise rejected', !!s8.error);

  var r1 = Stair.computeRoof({ pitch: 4, runFt: 12, overhangFt: 0 });
  near('R1 pitch angle', r1.angleDeg, 18.4349, 0.001);
  near('R1 slope percent', r1.slopePct, 33.3333, 0.001);
  near('R1 common rafter multiplier', r1.commonMult, 1.054093, 0.000001);
  near('R1 hip multiplier', r1.hipMult, 1.452966, 0.000001);
  near('R1 common rafter length', r1.commonRafterFt, 12.649111, 0.001);
  near('R1 hip rafter length', r1.hipRafterFt, 17.435596, 0.001);
  near('R1 ridge rise', r1.riseFt, 4, 0.0001);

  var r2 = Stair.computeRoof({ pitch: 6, runFt: 10, overhangFt: 2 });
  near('R2 angle', r2.angleDeg, 26.565051, 0.0001);
  near('R2 common multiplier', r2.commonMult, 1.118034, 0.000001);
  near('R2 hip multiplier', r2.hipMult, 1.5, 0.000001);
  near('R2 common rafter with overhang', r2.commonRafterFt, 13.416408, 0.001);
  near('R2 hip rafter with overhang', r2.hipRafterFt, 18, 0.0001);
  near('R2 total rise', r2.totalRiseFt, 6, 0.0001);

  var r3 = Stair.computeRoof({ pitch: 12, runFt: 10, overhangFt: 0 });
  near('R3 12:12 is 45 degrees', r3.angleDeg, 45, 0.0001);
  near('R3 slope is 100 percent', r3.slopePct, 100, 0.0001);
  near('R3 common multiplier is root 2', r3.commonMult, 1.414214, 0.000001);
  near('R3 hip multiplier', r3.hipMult, 1.732051, 0.000001);
  var r4 = Stair.computeRoof({ pitch: 0, runFt: 10 });
  ok('R4 flat pitch rejected', !!r4.error);

  /* ---------------- 9. Battery runtime ---------------- */
  var b1 = Battery.compute({ loadW: 100, voltage: 12, capacity: 100, capacityUnit: 'ah', chemistry: 'lifepo4', inverterEff: 90 });
  near('B1 nominal Wh', b1.nominalWh, 1200, 0.0001);
  near('B1 load current', b1.loadCurrent, 9.259259, 0.00001);
  near('B1 usable Ah at 90 percent DoD', b1.usableAh, 90, 0.0001);
  near('B1 runtime hours', b1.runtimeHours, 9.72, 0.0001);
  eq('B1 runtime minutes', b1.runtimeMinutes, 583);
  near('B1 LiFePO4 comparison row', b1.compare[0].hours, 9.72, 0.0001);

  var b2 = Battery.compute({ loadW: 100, voltage: 12, capacity: 100, capacityUnit: 'ah', chemistry: 'agm', inverterEff: 90, peukert: true, peukertExp: 1.25 });
  near('B2 Peukert factor', b2.peukertFactor, 0.857232, 0.00001);
  near('B2 usable Ah', b2.usableAh, 42.8616, 0.001);
  near('B2 runtime hours', b2.runtimeHours, 4.62905, 0.0001);
  near('B2 lead row uses the AGM default exponent', b2.compare[1].hours, 4.92326, 0.0001);

  var b3 = Battery.compute({ loadW: 100, voltage: 12, capacity: 100, capacityUnit: 'ah', chemistry: 'agm', inverterEff: 90, peukert: false });
  near('B3 Peukert off gives the rated half', b3.usableAh, 50, 0.0001);
  near('B3 runtime hours', b3.runtimeHours, 5.4, 0.0001);

  var b4 = Battery.compute({ loadW: 200, voltage: 12, capacity: 1280, capacityUnit: 'wh', chemistry: 'lifepo4', inverterEff: 90 });
  near('B4 Wh input, nominal Ah', b4.nominalAh, 106.6667, 0.001);
  near('B4 runtime hours', b4.runtimeHours, 5.184, 0.0001);

  var b5 = Battery.compute({ loadW: 100, voltage: 12, capacity: 100, capacityUnit: 'ah', chemistry: 'lifepo4', inverterEff: 90, targetHours: 8 });
  near('B5 Ah needed for the target hours', b5.ahForTarget, 82.3045, 0.001);
  near('B5 Wh needed for the target hours', b5.whForTarget, 987.654, 0.01);

  var b6 = Battery.compute({ loadW: 0, voltage: 12, capacity: 100 });
  ok('B6 zero load rejected', !!b6.error);
  var b7 = Battery.compute({ loadW: 100, voltage: 12, capacity: 0 });
  ok('B7 zero capacity rejected', !!b7.error);
  var b8 = Battery.compute({ loadW: 100, voltage: 0, capacity: 100 });
  ok('B8 zero voltage rejected', !!b8.error);
  var b9 = Battery.compute({ loadW: 50, voltage: 48, capacity: 100, capacityUnit: 'ah', chemistry: 'lifepo4', inverterEff: 100 });
  near('B9 48 V pack at full efficiency', b9.runtimeHours, 86.4, 0.0001);

  /* ---------------- 10. Streamer payout ---------------- */
  var w1 = Streamer.compute({ platform: 'twitch', bits: 5000, tier1: 100, tier2: 0, tier3: 0, partnerPlus: false, inApp: false, taxRatePct: 0 });
  near('W1 bits pay one cent each', w1.lines[0].creator, 50, 0.0001);
  near('W1 tier 1 at 50 percent', w1.lines[1].creator, 249.5, 0.0001);
  near('W1 creator total', w1.creatorTotal, 299.5, 0.0001);
  near('W1 gross', w1.grossTotal, 549, 0.0001);
  near('W1 net with no withholding', w1.net, 299.5, 0.0001);
  near('W1 take of gross', w1.takeOfGross, 0.545537, 0.000001);

  var w2 = Streamer.compute({ platform: 'twitch', tier1: 100, inApp: true, taxRatePct: 0 });
  near('W2 app store cut before the split', w2.creatorTotal, 174.65, 0.0001);
  near('W2 store fee recorded', w2.storeTotal, 149.7, 0.0001);

  var w3 = Streamer.compute({ platform: 'twitch', tier1: 100, partnerPlus: true, taxRatePct: 0 });
  near('W3 Partner Plus 70 percent', w3.creatorTotal, 349.3, 0.0001);

  var w4 = Streamer.compute({ platform: 'youtube', superChatGross: 1000, memberships: 200, memberPrice: 4.99, inApp: false, taxRatePct: 0 });
  near('W4 YouTube gross', w4.grossTotal, 1998, 0.0001);
  near('W4 YouTube 70 percent', w4.creatorTotal, 1398.6, 0.0001);

  var w5 = Streamer.compute({ platform: 'youtube', superChatGross: 1000, memberships: 200, memberPrice: 4.99, inApp: true, taxRatePct: 0 });
  near('W5 iOS purchase halves the take', w5.creatorTotal, 979.02, 0.0001);

  var w6 = Streamer.compute({ platform: 'kick', tier1: 100, tier2: 10, taxRatePct: 0 });
  near('W6 Kick gross', w6.grossTotal, 598.9, 0.0001);
  near('W6 Kick 95 percent', w6.creatorTotal, 568.955, 0.0001);

  var w7 = Streamer.compute({ platform: 'twitch', bits: 5000, tier1: 100, taxRatePct: 30 });
  near('W7 30 percent withholding', w7.net, 209.65, 0.0001);
  var w8 = Streamer.compute({ platform: 'twitch', bits: 5000, tier1: 100, taxRatePct: 15 });
  near('W8 15 percent treaty rate', w8.net, 254.575, 0.0001);

  var w9 = Streamer.compute({ platform: 'twitch' });
  ok('W9 empty activity rejected', !!w9.error);
  var w10 = Streamer.compare({ tier1: 100, bits: 0, taxRatePct: 0 });
  eq('W10 comparison covers three platforms', w10.rows.length, 3);
  eq('W10 Kick wins a plain tier 1 sub', w10.best, 'kick');
  var w11 = Streamer.compare({ subGross: 499, taxRatePct: 0 });
  near('W11 same sub revenue on Twitch', w11.rows[0].net, 249.5, 0.0001);
  near('W11 same sub revenue on YouTube', w11.rows[1].net, 349.3, 0.0001);
  near('W11 same sub revenue on Kick', w11.rows[2].net, 474.05, 0.0001);
  eq('W11 Kick wins on the same revenue', w11.best, 'kick');
  var w12 = Streamer.compare({ subGross: 499, inApp: true, taxRatePct: 0 });
  near('W12 store fee applies to every row', w12.rows[0].net, 174.65, 0.0001);
  near('W12 Kick after the store fee', w12.rows[2].net, 331.835, 0.0001);
  var w13 = Streamer.compare({ subGross: 499, partnerPlus: true, taxRatePct: 0 });
  near('W13 Partner Plus lifts the Twitch row', w13.rows[0].net, 349.3, 0.0001);
  eq('W13 Partner Plus ties YouTube', w13.rows[0].net === w13.rows[1].net, true);

  /* ---------------- 11. 3D print cost ---------------- */
  var p1 = Print3D.compute({
    spoolPrice: 25, spoolWeightG: 1000, modelG: 120, purgeG: 40, supportG: 20,
    printHours: 8, powerW: 120, kwhPrice: 0.16, printerPrice: 600, lifeHours: 4000,
    laborMin: 0, laborRate: 0, extraCost: 0, failPct: 5, marginPct: 30, feePct: 9.5, feeFlat: 0.2
  });
  near('P1 cost per gram', p1.costPerG, 0.025, 0.000001);
  near('P1 material grams including purge and support', p1.materialG, 180, 0.0001);
  near('P1 material cost', p1.materialCost, 4.5, 0.0001);
  near('P1 energy cost', p1.energyCost, 0.1536, 0.00001);
  near('P1 depreciation', p1.deprCost, 1.2, 0.0001);
  near('P1 failure multiplier', p1.wasteMultiplier, 1.052632, 0.000001);
  near('P1 total cost with failures', p1.cost, 6.16168, 0.0001);
  near('P1 recommended price', p1.price, 10.51518, 0.0001);
  near('P1 marketplace fee', p1.feeAmount, 1.198942, 0.0001);
  near('P1 profit', p1.profit, 3.154554, 0.0001);
  near('P1 realised margin', p1.margin, 0.3, 0.000001);
  near('P1 break-even price', p1.breakEvenPrice, 7.029485, 0.0001);
  near('P1 purge share of the filament', p1.purgeShare, 0.222222, 0.000001);

  var p2 = Print3D.compute({
    spoolPrice: 20, spoolWeightG: 1000, modelG: 50, purgeG: 0, supportG: 0,
    printHours: 2, powerW: 100, kwhPrice: 0.20, printerPrice: 300, lifeHours: 3000,
    laborMin: 10, laborRate: 18, extraCost: 0.5, failPct: 0, marginPct: 40, feePct: 0, feeFlat: 0
  });
  near('P2 material cost', p2.materialCost, 1.0, 0.0001);
  near('P2 labour', p2.laborCost, 3, 0.0001);
  near('P2 total cost', p2.cost, 1 + 0.04 + 0.2 + 3 + 0.5, 0.0001);
  near('P2 price at 40 percent margin', p2.price, (4.74) / 0.6, 0.0001);
  near('P2 profit', p2.profit, 4.74 * 0.4 / 0.6, 0.0001);

  var p3 = Print3D.compute({ spoolPrice: 25, spoolWeightG: 1000, modelG: 0 });
  ok('P3 zero part weight rejected', !!p3.error);
  var p4 = Print3D.compute({ spoolPrice: 25, spoolWeightG: 0, modelG: 100 });
  ok('P4 zero spool weight rejected', !!p4.error);
  var p5 = Print3D.compute({ spoolPrice: 25, spoolWeightG: 1000, modelG: 100, printHours: 4, marginPct: 80, feePct: 25 });
  ok('P5 margin plus fees over 100 rejected', !!p5.error);

  /* ---------------- 12. EXIF scanner ---------------- */
  function bytesOf(str) {
    var a = [];
    for (var n = 0; n < str.length; n++) a.push(str.charCodeAt(n) & 255);
    return a;
  }
  function be16(n) { return [(n >> 8) & 255, n & 255]; }
  function le16(n) { return [n & 255, (n >> 8) & 255]; }
  function be32(n) { return [(n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function le32(n) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255]; }
  function entry(tag, type, count, value4) { return le16(tag).concat(le16(type), le32(count), value4); }

  function tiffWithExif() {
    var make = bytesOf('Canon\u0000');
    var model = bytesOf('EOS R6\u0000');
    var date = bytesOf('2024:05:01 12:34:56\u0000');
    var ifd0Len = 2 + 4 * 12 + 4;
    var makeOff = 8 + ifd0Len;
    var modelOff = makeOff + make.length;
    var exifIfdOff = modelOff + model.length;
    var dateOff = exifIfdOff + 2 + 12 + 4;
    var gpsOff = dateOff + date.length;
    var ratOff = gpsOff + 2 + 24 + 4;

    var t = bytesOf('II').concat(le16(42), le32(8));
    t = t.concat(le16(4));
    t = t.concat(entry(0x010F, 2, make.length, le32(makeOff)));
    t = t.concat(entry(0x0110, 2, model.length, le32(modelOff)));
    t = t.concat(entry(0x8769, 4, 1, le32(exifIfdOff)));
    t = t.concat(entry(0x8825, 4, 1, le32(gpsOff)));
    t = t.concat(le32(0));
    t = t.concat(make, model, le16(1), entry(0x9003, 2, date.length, le32(dateOff)), le32(0));
    t = t.concat(date);
    t = t.concat(le16(2));
    t = t.concat(entry(0x0001, 2, 2, [0x4E, 0, 0, 0]));
    t = t.concat(entry(0x0002, 5, 3, le32(ratOff)));
    t = t.concat(le32(0));
    t = t.concat(le32(37), le32(1), le32(46), le32(1), le32(3000), le32(100));
    return t;
  }

  function jpegWithExif() {
    var payload = bytesOf('Exif\u0000\u0000').concat(tiffWithExif());
    var segLen = payload.length + 2;
    var out = [0xFF, 0xD8, 0xFF, 0xE1].concat(be16(segLen), payload);
    out = out.concat([0xFF, 0xDA], be16(12), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0xFF, 0xD9]);
    return new Uint8Array(out);
  }
  function plainJpeg() {
    return new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10].concat(bytesOf('JFIF\u0000'), [1, 1, 0, 0, 1, 0, 1, 0, 0], [0xFF, 0xDA, 0x00, 0x0C], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0xFF, 0xD9]));
  }
  function pngWith(chunks) {
    var out = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
    chunks.forEach(function (c) { out = out.concat(be32(c.data.length), bytesOf(c.type), c.data, [0, 0, 0, 0]); });
    out = out.concat(be32(0), bytesOf('IEND'), [0, 0, 0, 0]);
    return new Uint8Array(out);
  }
  function webpWith(chunks) {
    var body = bytesOf('WEBP');
    chunks.forEach(function (c) {
      body = body.concat(bytesOf(c.type), le32(c.data.length), c.data);
      if (c.data.length % 2) body.push(0);
    });
    return new Uint8Array(bytesOf('RIFF').concat(le32(body.length), body));
  }

  var x1 = ExifScan.summarize(jpegWithExif());
  eq('X1 detected as JPEG', x1.type, 'jpeg');
  eq('X1 EXIF seen', x1.hasExif, true);
  eq('X1 GPS seen', x1.hasGps, true);
  eq('X1 camera make', x1.make, 'Canon');
  eq('X1 camera model', x1.model, 'EOS R6');
  eq('X1 original date', x1.dateTimeOriginal, '2024:05:01 12:34:56');
  eq('X1 risk is GPS', x1.risk, 'gps');
  ok('X1 fields list camera and location', x1.fields.some(function (f) { return f.key === 'camera'; }) && x1.fields.some(function (f) { return f.key === 'gps'; }));

  var x2 = ExifScan.summarize(plainJpeg());
  eq('X2 plain JPEG still a JPEG', x2.type, 'jpeg');
  eq('X2 no EXIF', x2.hasExif, false);
  eq('X2 risk is clean', x2.risk, 'clean');
  eq('X2 no fields to strip', x2.fields.length, 0);

  var x3 = ExifScan.summarize(pngWith([
    { type: 'IHDR', data: [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0] },
    { type: 'eXIf', data: tiffWithExif() }
  ]));
  eq('X3 detected as PNG', x3.type, 'png');
  eq('X3 PNG EXIF chunk seen', x3.hasExif, true);
  eq('X3 PNG GPS read', x3.hasGps, true);

  var x4 = ExifScan.summarize(pngWith([
    { type: 'IHDR', data: [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0] },
    { type: 'tEXt', data: bytesOf('Comment\u0000made on a phone') }
  ]));
  eq('X4 text chunk seen', x4.hasText, true);
  eq('X4 risk is metadata', x4.risk, 'meta');

  var x5 = ExifScan.summarize(webpWith([
    { type: 'VP8X', data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { type: 'EXIF', data: tiffWithExif() }
  ]));
  eq('X5 detected as WebP', x5.type, 'webp');
  eq('X5 WebP EXIF chunk seen', x5.hasExif, true);
  eq('X5 WebP camera read', x5.make, 'Canon');

  var x6 = ExifScan.summarize(bytesOf('not an image at all'));
  eq('X6 unknown bytes have no type', x6.type, null);
  eq('X6 unknown bytes unsupported', x6.supported, false);
  var x7 = ExifScan.summarize(new Uint8Array(0));
  eq('X7 empty input is safe', x7.size, 0);

  /* Motorola byte order ("MM") puts the same tags in the opposite order; a parser
     that assumes "II" reports an empty camera on half the DSLRs ever made. */
  function beTiff() {
    var make = bytesOf('Nikon\u0000');
    var model = bytesOf('Z 6II\u0000');
    var ifdLen = 2 + 3 * 12 + 4;
    var makeOff = 8 + ifdLen, modelOff = makeOff + make.length;
    var t = bytesOf('MM').concat(be16(42), be32(8), be16(3));
    t = t.concat(be16(0x010F), be16(2), be32(make.length), be32(makeOff));
    t = t.concat(be16(0x0110), be16(2), be32(model.length), be32(modelOff));
    t = t.concat(be16(0x0112), be16(3), be32(1), be16(8), [0, 0]);
    t = t.concat(be32(0), make, model);
    return t;
  }
  var payloadBE = bytesOf('Exif\u0000\u0000').concat(beTiff());
  var beJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1].concat(be16(payloadBE.length + 2), payloadBE,
    [0xFF, 0xDA], be16(12), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0xFF, 0xD9]));
  var x13 = ExifScan.summarize(beJpeg);
  eq('X13 big-endian make', x13.make, 'Nikon');
  eq('X13 big-endian model', x13.model, 'Z 6II');
  eq('X13 big-endian orientation', x13.orientation, 8);

  eq('X8 clean name for a HEIC', ExifScan.cleanFileName('IMG_2041.HEIC'), 'IMG_2041-clean.jpg');
  eq('X9 clean name keeps the PNG type', ExifScan.cleanFileName('shot.png', 'image/png'), 'shot-clean.png');
  eq('X10 non-ascii name falls back', ExifScan.cleanFileName('\uB0B4 \uC0AC\uC9C4.jpg'), 'image-clean.jpg');
  eq('X11 byte formatting', ExifScan.formatBytes(1536), '1.5 KB');
  eq('X12 megabyte formatting', ExifScan.formatBytes(3 * 1024 * 1024), '3.00 MB');


  /* ---------------- 13. Portable generator sizing ---------------- */
  var g1 = Generator.compute({
    loads: [{ name: 'Fridge', run: 150, surge: 1200 }, { name: 'Window AC', run: 700, surge: 1500 }],
    mode: 'sequential', marginPct: 20, surgeMarginPct: 5
  });
  near('G1 running total', g1.runTotal, 850, 0.001);
  near('G1 sequential surge', g1.sequentialSurge, 1900, 0.001);
  near('G1 simultaneous surge', g1.simultaneousSurge, 2700, 0.001);
  eq('G1 peak is the fridge', g1.peak.name, 'Fridge');
  eq('G1 recommended running', g1.recommendedRunRounded, 1600);
  eq('G1 recommended peak', g1.recommendedSurge, 2000);
  eq('G1 outlet', g1.outlet.key, '20a120');

  var g2 = Generator.compute({
    loads: [{ name: 'Fridge', run: 150, surge: 1200 }, { name: 'Window AC', run: 700, surge: 1500 }],
    mode: 'simultaneous', marginPct: 20, surgeMarginPct: 5
  });
  eq('G2 simultaneous recommended running', g2.recommendedRunRounded, 2300);
  eq('G2 simultaneous recommended peak', g2.recommendedSurge, 2900);
  eq('G2 outlet moves up to 30 A', g2.outlet.key, '30a120');

  var g3 = Generator.compute({
    loads: [{ name: 'Fridge', run: 150, surge: 1200, qty: 2 }, { name: 'Router', run: 15, surge: 15 }],
    mode: 'sequential', marginPct: 15
  });
  near('G3 quantity doubles the running load', g3.runTotal, 315, 0.001);
  near('G3 only one motor starts at a time', g3.sequentialSurge, 1365, 0.001);
  eq('G3 rounds up to whole hundreds', g3.recommendedRunRounded % 100, 0);

  var g4 = Generator.compute({ loads: [] });
  eq('G4 empty list is an error', !!g4.error, true);

  var g5 = Generator.compute({ loads: [{ name: 'Heater', run: 500, surge: 300 }], marginPct: 0, surgeMarginPct: 0 });
  near('G5 surge below running is clamped', g5.surgeAll, 500, 0.001);
  eq('G5 no margin, no surge, resistive load', g5.recommendedRunRounded, 500);
  eq('G5 peak clears the 1.25 ratio', g5.recommendedSurge, 700);

  var g6 = Generator.compute({ loads: [{ name: 'Odd load', run: 333, surge: 333 }], marginPct: 20, surgeMarginPct: 5 });
  eq('G6 399.6 W rounds to 400', g6.recommendedRunRounded, 400);
  eq('G6 400 W on a 20 A circuit', g6.outlet.key, '20a120');
  eq('G6 outlet above 5 kW needs 240 V', Generator.outletFor(5000).key, '30a240');
  eq('G6 outlet above 12 kW is standby', Generator.outletFor(13000).key, 'over');

  /* ---------------- 14. Towing, tongue weight and payload ---------------- */
  var t1 = Towing.compute({
    units: 'lb', payloadCapacity: 1600, maxTowing: 9200, hitchLimit: 920,
    passengers: 400, vehicleCargo: 300, trailerWeight: 6000, tongueMode: 'ratio', tonguePct: 12, wdh: false
  });
  near('T1 payload used', t1.payloadUsed, 1420, 0.001);
  near('T1 payload left', t1.payloadRemaining, 180, 0.001);
  near('T1 tongue weight', t1.tongueWeight, 720, 0.001);
  near('T1 tongue share', t1.tonguePct, 12, 0.001);
  eq('T1 verdict', t1.verdict, 'pass');
  near('T1 largest trailer from payload', t1.maxTrailer, 7500, 0.001);
  eq('T1 limited by payload, not the tow rating', t1.limitedBy, 'payload');

  var t2 = Towing.compute({
    units: 'lb', payloadCapacity: 1600, maxTowing: 9200, hitchLimit: 920,
    passengers: 400, vehicleCargo: 300, trailerWeight: 8000, tongueMode: 'ratio', tonguePct: 15, wdh: false
  });
  near('T2 payload is 300 lb over', t2.payloadUsed, 1900, 0.001);
  eq('T2 payload over', t2.payloadStatus, 'over');
  eq('T2 hitch over', t2.hitchStatus, 'over');
  eq('T2 verdict', t2.verdict, 'over');
  eq('T2 reports two reasons', t2.reasons.length, 2);

  var t3 = Towing.compute({
    units: 'lb', payloadCapacity: 1600, maxTowing: 9200, hitchLimit: 920,
    passengers: 200, vehicleCargo: 100, trailerWeight: 4000, tongueMode: 'ratio', tonguePct: 8
  });
  near('T3 eight percent tongue', t3.tonguePct, 8, 0.001);
  eq('T3 light tongue is a caution', t3.verdict, 'caution');
  eq('T3 payload itself passes', t3.payloadStatus, 'ok');

  var t4 = Towing.compute({
    units: 'kg', payloadCapacity: 726, maxTowing: 4173, hitchLimit: 417, hitchLimitWDH: 835,
    passengers: 200, trailerWeight: 2000, tongueMode: 'measured', tongueWeight: 220, wdh: true, wdhWeight: 40
  });
  near('T4 kilograms stay kilograms', t4.payloadUsed, 460, 0.5);
  near('T4 payload capacity stays kilograms', t4.payloadCapacity, 726, 0.5);
  near('T4 tongue weight stays kilograms', t4.tongueWeight, 220, 0.5);
  near('T4 tongue share still 11 percent', t4.tonguePct, 11, 0.01);
  eq('T4 WDH uses the distribution rating', t4.hitchStatus, 'ok');
  eq('T4 verdict', t4.verdict, 'pass');

  var t5 = Towing.compute({
    units: 'lb', payloadCapacity: 1600, maxTowing: 9200, hitchLimit: 920, hitchLimitWDH: 1200,
    passengers: 400, vehicleCargo: 300, trailerWeight: 6000, tongueMode: 'ratio', tonguePct: 12, wdh: true
  });
  near('T5 WDH hardware counts as payload', t5.payloadUsed, 1510, 0.001);
  eq('T5 payload is nearly gone', t5.payloadStatus, 'caution');
  near('T5 tongue is inside the WDH limit', t5.hitchPct, 60, 0.001);

  var t6 = Towing.compute({
    units: 'lb', payloadCapacity: 1600, maxTowing: 9200, hitchLimit: 920,
    passengers: 400, vehicleCargo: 300, trailerWeight: 8740, tongueMode: 'ratio', tonguePct: 10
  });
  eq('T6 at 95 percent of the tow rating', t6.towingStatus, 'caution');

  var t7 = Towing.compute({ units: 'lb', payloadCapacity: 0 });
  eq('T7 missing payload is an error', !!t7.error, true);

  /* ---------------- 15. Aquarium stocking ---------------- */
  var a1 = Aquarium.compute({
    tankMode: 'preset', tankId: '20l', filterGph: 100, filterUnit: 'gph',
    species: [{ id: 'neon', qty: 6 }]
  });
  near('A1 20 long volume', a1.gallons, 18.7013, 0.001);
  near('A1 surface area', a1.surfaceIn2, 360, 0.001);
  near('A1 turnover', a1.turnover, 5.3472, 0.001);
  near('A1 capacity with filter credit', a1.capacityInches, 37.5, 0.001);
  near('A1 stocking level', a1.stockingPct, 24, 0.001);
  eq('A1 band', a1.band.key, 'roomy');
  near('A1 filter needed at 4x', a1.requiredGph, 74.805, 0.01);
  eq('A1 filtration passes', a1.filtrationStatus, 'ok');
  eq('A1 no warnings for six neons', a1.warnings.length, 0);

  var a2 = Aquarium.compute({
    tankMode: 'preset', tankId: '20l', filterGph: 100,
    species: [{ id: 'common-pleco', qty: 10 }]
  });
  ok('A2 ten plecos are overstocked', a2.stockingPct > 100, 'got ' + a2.stockingPct);
  eq('A2 band', a2.band.key, 'heavy');
  eq('A2 min tank warning', a2.warnings.some(function (w) { return w.type === 'min-tank'; }), true);
  eq('A2 filter warning', a2.warnings.some(function (w) { return w.type === 'filtration'; }), true);

  var a3 = Aquarium.compute({
    tankMode: 'dims', dims: { l: 60, w: 30, h: 40 }, dimUnit: 'cm', filterGph: 600,
    species: [{ id: 'betta', qty: 1 }, { id: 'guppy', qty: 6 }]
  });
  near('A3 centimetres convert to gallons', a3.gallons, 19.0204, 0.001);
  eq('A3 betta with guppies is flagged', a3.warnings.some(function (w) { return w.type === 'aggression'; }), true);

  var a4 = Aquarium.compute({
    tankMode: 'preset', tankId: '55', filterGph: 300,
    species: [{ id: 'discus', qty: 5 }, { id: 'white-cloud', qty: 6 }]
  });
  eq('A4 discus needs a bigger tank', a4.warnings.some(function (w) { return w.type === 'min-tank'; }), true);
  eq('A4 temperatures do not overlap', a4.tempRange.conflict, true);
  eq('A4 temp warning raised', a4.warnings.some(function (w) { return w.type === 'temp'; }), true);

  var a5 = Aquarium.compute({
    tankMode: 'preset', tankId: '55', filterGph: 300,
    species: [{ id: 'fancy-goldfish', qty: 2 }]
  });
  eq('A5 messy fish need 6x turnover', a5.baseTurnover, 6);
  near('A5 required flow', a5.requiredGph, 56.7273 * 6, 0.05);
  eq('A5 filter is short of it', a5.filtrationStatus, 'caution');

  var a6 = Aquarium.compute({
    tankMode: 'volume', gallons: 20, filterGph: 100, species: [{ id: 'neon', qty: 2 }]
  });
  near('A6 volume-only surface is a cube', a6.surfaceIn2, 277.2, 0.9);
  eq('A6 two neons are a schooling problem', a6.warnings.some(function (w) { return w.type === 'schooling'; }), true);

  var a7 = Aquarium.compute({
    tankMode: 'preset', tankId: '10', filterGph: 40, species: [{ custom: true, name: 'Test fish', size: 2, body: 'medium', minGal: 10, qty: 4 }]
  });
  eq('A7 custom species is counted', a7.rows.length, 1);
  near('A7 custom bioload 2 × 1.3 × 1.1 × 4', a7.demand, 11.44, 0.01);

  var a8 = Aquarium.compute({ tankMode: 'preset', tankId: '20l', filterGph: 40, species: [] });
  eq('A8 empty tank is roomy', a8.stockingPct, 0);
  eq('A8 only the small filter is worth mentioning', a8.warnings.length, 1);
eq('A8 and it is the filtration note', a8.warnings[0].type, 'filtration');

  /* ---------------- 16. Pool chemicals ---------------- */
  var p1 = Pool.compute({
    volumeMode: 'gallons', gallons: 20000, fc: { current: 1, target: 3 }, chlorine: 'liquid10',
    ph: { current: 7.8, target: 7.4 }, ta: { current: 100, target: 100 }
  });
  near('P1 free chlorine needed', p1.fc.delta, 2, 0.001);
  near('P1 10 percent dose in gallons', p1.fc.selected.gallons, 0.4, 0.0001);
  near('P1 10 percent dose in fl oz', p1.fc.selected.flOz, 51.2, 0.01);
  eq('P1 pH direction down', p1.ph.direction, 'down');
  eq('P1 requires acid demand test', p1.ph.needsDemandTest, true);
  eq('P1 no unverified acid dose', p1.ph.down, null);

  var p2 = Pool.compute({
    volumeMode: 'shape', dims: { shape: 'rect', unit: 'ft', length: 20, width: 40, depth: 4.5 },
    fc: { current: 0, target: 10, shock: true, cya: 40 }, chlorine: 'calhypo'
  });
  near('P2 rectangular volume', p2.volumeGal, 26929.87, 0.1);
  near('P2 SLAM level is 40 percent of CYA', p2.fc.target, 16, 0.001);
  near('P2 cal-hypo pounds', p2.fc.selected.lb, 5.532, 0.01);
  near('P2 dichlor also adds CYA', p2.fc.cyaAdded, 14.4, 0.01);

  var p3 = Pool.compute({
    volumeMode: 'shape', dims: { shape: 'round', unit: 'ft', diameter: 18, depth: 4 },
    fc: { current: 2, target: 4, cya: 0 }, chlorine: 'liquid125'
  });
  near('P3 round pool volume', p3.volumeGal, 7614.24, 0.5);
  near('P3 12.5 percent dose', p3.fc.selected.flOz, 15.59, 0.05);

  var p4 = Pool.compute({
    volumeMode: 'shape', dims: { shape: 'rect', unit: 'm', length: 10, width: 5, depth: 1.5 },
    fc: { current: 1, target: 3 }, chlorine: 'dichlor'
  });
  near('P4 metres to gallons', p4.volumeGal, 19812.9, 1);
  near('P4 dichlor dose', p4.fc.selected.lb, 0.5905, 0.001);

  var p5 = Pool.compute({
    volumeMode: 'gallons', gallons: 10000, fc: { current: 3, target: 3 }, ta: { current: 60, target: 100 }
  });
  near('P5 baking soda for 40 ppm', p5.ta.dose.bakingSodaLb, 5.6, 0.01);
  eq('P5 no chlorine dose when already there', p5.fc.delta, 0);

  var p6 = Pool.compute({
    volumeMode: 'gallons', gallons: 10000, fc: { current: 1, target: 3 }, ta: { current: 140, target: 100 }
  });
  eq('P6 alkalinity down', p6.ta.dose.direction, 'down');
  eq('P6 lower TA requires test', p6.ta.dose.requiresTest, true);
  eq('P6 no acid quantity', 'muriaticGal' in p6.ta.dose, false);

  var p7 = Pool.compute({ volumeMode: 'liters', liters: 50000, fc: { current: 1, target: 3 } });
  near('P7 litres to gallons', p7.volumeGal, 13208.6, 1);

  var p8 = Pool.compute({ volumeMode: 'gallons', gallons: 50, fc: { current: 1, target: 3 } });
  eq('P8 under 100 gallons is rejected', !!p8.error, true);

  var p9 = Pool.compute({
    volumeMode: 'gallons', gallons: 10000, fc: { current: 2, target: 10, shock: true, cya: 0 },
    ph: { current: 7.4, target: 7.4 }
  });
  near('P9 shock without CYA is 10 ppm', p9.fc.target, 10, 0.001);
  eq('P9 pH in range needs nothing', p9.ph.up === null && p9.ph.down === null, true);

  var p10 = Pool.compute({
    volumeMode: 'gallons', gallons: 10000, fc: { current: 2, target: 3 }, ph: { current: 7.2, target: 7.6 },
    ta: { current: 100, target: 100 }
  });
  eq('P10 pH direction up', p10.ph.direction, 'up');
  eq('P10 requires base demand test', p10.ph.needsDemandTest, true);
  eq('P10 no unverified base dose', p10.ph.up, null);
  var p11 = Pool.compute({gallons:10000, ph:{current:7.8,target:6.5}, ta:{current:100,target:100}});
  eq('P11 target outside residential range is blocked', p11.ph.direction, 'unknown');
  ok('P11 no pH dose for invalid target', p11.ph.blocked && p11.ph.up === null && p11.ph.down === null);
  var p12 = Pool.compute({gallons:10000, ph:{current:7.4,target:7.4}, ta:{current:'',target:120}});
  eq('P12 missing measured TA does not imply 100 ppm', p12.ta.dose, null);
  ok('P12 missing measured TA is reported', !!p12.ta.blocked);

  /* ---------------- 17. 12V/24V DC wire gauge ---------------- */
  var w1 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 10, length: 15, lengthUnit: 'ft',
    conductor: 'cu', maxDropPct: 3
  });
  near('W1 round-trip feet', w1.roundTripFt, 30, 0.001);
  near('W1 circular mils required', w1.cmRequired, 10750, 0.5);
  eq('W1 gauge', w1.awg, '8');
  near('W1 drop volts', w1.dropV, 0.234404, 0.0001);
  near('W1 drop percent', w1.dropPct, 1.95337, 0.001);
  near('W1 volts at load', w1.voltsAtLoad, 11.7656, 0.0005);
  near('W1 power lost', w1.lossW, 2.34404, 0.001);
  eq('W1 limited by', w1.limitedBy, 'voltage drop');
  near('W1 fuse needed', w1.fuseNeeded, 12.5, 0.001);
  eq('W1 fuse', w1.fuse, 15);
  eq('W1 fuse protects the cable', w1.fuseOk, true);
  eq('W1 ampacity', w1.ampacity, 50);
  near('W1 mm2', w1.mm2, 8.37, 0.001);
  eq('W1 table has every size', w1.table.length, 13);
  eq('W1 table marks the chosen size', w1.table.filter(function (s) { return s.isChosen; })[0].awg, '8');
  eq('W1 10 AWG shown as failing the drop', w1.table.filter(function (s) { return s.awg === '10'; })[0].passesDrop, false);

  var w2 = DcWire.compute({
    voltage: 24, loadMode: 'watts', watts: 600, powerFactor: 1, length: 30, lengthUnit: 'ft',
    conductor: 'cu', maxDropPct: 2
  });
  near('W2 amps from watts', w2.amps, 25, 0.001);
  near('W2 allowed drop volts', w2.maxDropV, 0.48, 0.0001);
  eq('W2 gauge', w2.awg, '4');
  near('W2 drop volts', w2.dropV, 0.46356, 0.0005);

  var w3 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 150, length: 3, lengthUnit: 'ft',
    conductor: 'cu', maxDropPct: 3
  });
  eq('W3 ampacity sets the size', w3.limitedBy, 'ampacity');
  eq('W3 150 A continuous needs 3/0', w3.awg, '3/0');
  eq('W3 drop-only size was smaller', w3.dropPickedAwg, '4');
  near('W3 required ampacity is 125 percent', w3.ampacityRequired, 187.5, 0.0001);
  near('W3 drop volts', w3.dropV, 0.0691895, 0.0005);
  eq('W3 fuse fits the cable', w3.fuseOk, true);

  var w4 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 10, length: 5, lengthUnit: 'm',
    conductor: 'cu', maxDropPct: 3
  });
  near('W4 metres to feet', w4.lengthFt, 16.4042, 0.001);
  eq('W4 gauge', w4.awg, '8');

  var w5 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 20, length: 10, lengthUnit: 'ft',
    conductor: 'al', maxDropPct: 3
  });
  eq('W5 aluminium needs a bigger size', w5.awg, '6');
  eq('W5 aluminium ampacity', w5.ampacity, 50);

  var w6 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 10, length: 15, lengthUnit: 'ft',
    conductor: 'cu', maxDropPct: 1
  });
  eq('W6 tighter drop asks for more copper', w6.awg, '4');

  ok('W7 rejects a zero run', !!DcWire.compute({ voltage: 12, current: 5, length: 0, maxDropPct: 3 }).error);
  ok('W8 rejects a zero load', !!DcWire.compute({ voltage: 12, current: 0, length: 10, maxDropPct: 3 }).error);
  ok('W9 rejects a zero voltage', !!DcWire.compute({ voltage: 0, current: 5, length: 10, maxDropPct: 3 }).error);
  ok('W10 rejects a silly drop limit', !!DcWire.compute({ voltage: 12, current: 5, length: 10, maxDropPct: 80 }).error);
  ok('W11 rejects zero watts', !!DcWire.compute({ voltage: 12, loadMode: 'watts', watts: 0, length: 10, maxDropPct: 3 }).error);

  var w12 = DcWire.compute({
    voltage: 12, loadMode: 'amps', current: 200, length: 40, lengthUnit: 'ft',
    conductor: 'cu', maxDropPct: 1
  });
  eq('W12 impossible run and load are both called out', w12.limitedBy, 'both');
  eq('W12 marks the answer as not buildable', w12.adequate, false);
  ok('W12 impossible run still reports the largest cable', w12.awg === '4/0' && w12.dropPct > 1);
  ok('W12 carries the 4/0 limit out', w12.beyondDrop === true && w12.beyondAmpacity === true);
  var w13 = DcWire.compute({voltage:12,current:65,length:1,conductor:'cu',maxDropPct:3});
  eq('W13 next fuse upsize', w13.awg, '3');
  eq('W13 fuse is 90 A', w13.fuse, 90);
  eq('W13 complete combination passes', w13.adequate, true);
  eq('W13 limited by rounded fuse', w13.limitedBy, 'fuse');
  var w14 = DcWire.compute({voltage:12,current:182,length:1,conductor:'cu',maxDropPct:3});
  eq('W14 conductor alone passes', w14.wireAdequate, true);
  eq('W14 no combination for 250 A fuse', w14.adequate, false);
  eq('W14 fuse does not fit', w14.fuseOk, false);
  eq('W14 table shows no recommended row', w14.table.some(function(s){return s.isChosen;}), false);
  var w15 = DcWire.compute({voltage:12,current:800,length:1,conductor:'cu',maxDropPct:3});
  eq('W15 fuse above listed range is null', w15.fuse, null);
  eq('W15 no recommendation', w15.adequate, false);
  var w16 = DcWire.compute({voltage:12,current:1e308,length:1,conductor:'cu',maxDropPct:3});
  ok('W16 extreme load returns a readable error', !!w16.error);

  /* ---------------- 18. Epoxy resin volume and mix ---------------- */
  var e1 = Epoxy.compute({
    shape: 'rect', dimUnit: 'in', length: 24, width: 12, depth: 0.125, depthUnit: 'in',
    wastePct: 10, ratioA: 1, ratioB: 1, basis: 'volume', kitVolume: 1, kitUnit: 'gal', kitPrice: 60
  });
  near('E1 area sq in', e1.areaSqIn, 288, 0.001);
  near('E1 bare millilitres', e1.bareMl, 589.934, 0.01);
  near('E1 total millilitres', e1.totalMl, 648.928, 0.01);
  near('E1 total fluid ounces', e1.totalFlOz, 21.9429, 0.0005);
  near('E1 part A fluid ounces', e1.partA.flOz, 10.9714, 0.0005);
  near('E1 part A millilitres', e1.partA.ml, 324.464, 0.01);
  near('E1 part A grams', e1.partA.grams, 356.91, 0.05);
  near('E1 total grams', e1.totalGrams, 674.88, 0.1);
  near('E1 gallons', e1.totalGal, 0.17143, 0.00001);
  near('E1 weight ratio for a volume 1:1', e1.weightRatio, 1.12245, 0.0001);
  eq('E1 one kit covers it', e1.kits, 1);
  near('E1 kit cost', e1.kitCost, 60, 0.001);

  var e2 = Epoxy.compute({
    shape: 'round', dimUnit: 'in', diameter: 12, depth: 0.375, depthUnit: 'in',
    wastePct: 15, ratioA: 2, ratioB: 1, basis: 'volume'
  });
  near('E2 total millilitres', e2.totalMl, 799.27, 0.5);
  near('E2 part A millilitres', e2.partA.ml, 532.85, 0.5);
  near('E2 part B millilitres', e2.partB.ml, 266.42, 0.5);
  near('E2 part A fluid ounces', e2.partA.flOz, 18.018, 0.01);

  var e3 = Epoxy.compute({
    shape: 'rect', dimUnit: 'in', length: 10, width: 10, depth: 0.25, depthUnit: 'in',
    wastePct: 0, ratioA: 100, ratioB: 45, basis: 'weight', densityA: 1.10, densityB: 0.98
  });
  near('E3 volume still exact', e3.totalMl, 409.676, 0.05);
  near('E3 blended density is total mass over total volume', e3.blendedDensity, 1.059729, 0.0005);
  near('E3 total weight', e3.totalGrams, 434.146, 0.1);
  near('E3 part A grams', e3.partA.grams, 299.411, 0.1);
  near('E3 part B grams', e3.partB.grams, 134.735, 0.1);
  near('E3 part A volume from its density', e3.partA.ml, 272.192, 0.1);
  near('E3 part B volume from its density', e3.partB.ml, 137.485, 0.1);

  var e4 = Epoxy.compute({
    shape: 'area', area: 200, areaUnit: 'sqft', depth: 0.0625, depthUnit: 'in',
    wastePct: 0, ratioA: 1, ratioB: 1, basis: 'volume'
  });
  near('E4 litres for 200 sq ft', e4.totalL, 29.4967, 0.01);
  near('E4 gallons', e4.totalGal, 7.7922, 0.005);

  var e5 = Epoxy.compute({
    shape: 'rect', dimUnit: 'in', length: 24, width: 12, depth: 0.125, depthUnit: 'in',
    wastePct: 10, ratioA: 1, ratioB: 1, basis: 'volume', kitVolume: 100, kitUnit: 'ml', kitPrice: 5
  });
  eq('E5 small kits round up', e5.kits, 7);
  near('E5 small kit cost', e5.kitCost, 35, 0.001);

  var e6 = Epoxy.compute({
    shape: 'rect', dimUnit: 'cm', length: 30, width: 20, depth: 5, depthUnit: 'mm',
    wastePct: 0, ratioA: 1, ratioB: 1, basis: 'volume', densityA: 1, densityB: 1
  });
  near('E6 cm and mm to millilitres', e6.totalMl, 300, 0.001);
  near('E6 equal densities give a 1:1 weight ratio', e6.weightRatio, 1, 0.0001);

  ok('E7 rejects zero depth', !!Epoxy.compute({ shape: 'rect', length: 10, width: 10, depth: 0, depthUnit: 'in', ratioA: 1, ratioB: 1 }).error);
  ok('E8 rejects a zero ratio part', !!Epoxy.compute({ shape: 'rect', length: 10, width: 10, depth: 0.1, depthUnit: 'in', ratioA: 0, ratioB: 1 }).error);
  ok('E9 rejects a zero length', !!Epoxy.compute({ shape: 'rect', length: 0, width: 10, depth: 0.1, depthUnit: 'in', ratioA: 1, ratioB: 1 }).error);

  /* ---------------- 19. Tile, thinset and grout ---------------- */
  var t1 = Tile.compute({
    mode: 'dims', dimUnit: 'ft', length: 10, width: 12, layout: 'straight',
    tileW: 12, tileH: 12, tileUnit: 'in', tilesPerBox: 15, boxPrice: 30,
    joint: 0.125, jointUnit: 'in', thickness: 0.375, thickUnit: 'in',
    notch: 'q14', thinsetBagLb: 50, thinsetPrice: 18, groutBagLb: 10, groutPrice: 15
  });
  near('T1 area', t1.areaSqFt, 120, 0.001);
  near('T1 waste is 10 percent', t1.buySqFt, 132, 0.001);
  eq('T1 tiles', t1.tiles, 132);
  eq('T1 boxes', t1.boxes, 9);
  near('T1 box coverage', t1.boxCoverageSqFt, 15, 0.001);
  near('T1 tiles per sq ft', t1.tilesPerSqFt, 1, 0.0001);
  near('T1 thinset pounds', t1.thinsetLb, 109.56, 0.01);
  eq('T1 thinset bags', t1.thinsetBags, 3);
  near('T1 grout pounds per sq ft', t1.groutLbPerSqFt, 0.0651042, 0.00001);
  near('T1 grout pounds', t1.groutLb, 8.59375, 0.001);
  eq('T1 grout bags', t1.groutBags, 1);
  near('T1 tile cost', t1.tileCost, 270, 0.001);
  near('T1 total cost', t1.totalCost, 339, 0.001);

  var t2 = Tile.compute({
    mode: 'area', area: 100, areaUnit: 'm2', layout: 'diagonal',
    tileW: 60, tileH: 60, tileUnit: 'cm', tilesPerBox: 4,
    joint: 2, jointUnit: 'mm', thickness: 9, thickUnit: 'mm', notch: 'q38'
  });
  near('T2 area in sq ft', t2.areaSqFt, 1076.39, 0.05);
  near('T2 diagonal waste is 15 percent', t2.wastePct, 15, 0.001);
  eq('T2 tiles', t2.tiles, 320);
  eq('T2 boxes', t2.boxes, 80);
  near('T2 joint in mm', t2.jointMm, 2, 0.001);
  near('T2 grout per sq ft', t2.groutLbPerSqFt, 0.019685, 0.0001);
  near('T2 grout in kg per sq m', t2.groutLbPerSqFt * 10.7639 * 0.45359237, 0.0961, 0.001);

  var t3 = Tile.compute({
    mode: 'dims', dimUnit: 'ft', length: 5, width: 4, layout: 'custom', wastePct: 20,
    tileW: 2, tileH: 2, tileUnit: 'in', tilesPerBox: 36,
    joint: 0.125, jointUnit: 'in', thickness: 0.375, thickUnit: 'in', notch: 'custom', thinsetLbPerSqFt: 1.2
  });
  near('T3 custom waste', t3.wastePct, 20, 0.001);
  near('T3 custom thinset coverage', t3.lbPerSqFt, 1.2, 0.001);
  near('T3 mosaic grout per sq ft', t3.groutLbPerSqFt, 0.390625, 0.0001);
  near('T3 mosaic grout is 6x the 12 inch figure', t3.groutLbPerSqFt / 0.0651042, 6, 0.05);

  var t4 = Tile.compute({
    mode: 'dims', dimUnit: 'ft', length: 10, width: 10, layout: 'straight',
    tileW: 12, tileH: 24, tileUnit: 'in', tilesPerBox: 8, joint: 0.25, jointUnit: 'in',
    thickness: 0.375, thickUnit: 'in', notch: 'q12'
  });
  near('T4 large format tiles', t4.tiles, 55, 0.001);
  eq('T4 boxes', t4.boxes, 7);
  near('T4 half-inch notch coverage', t4.lbPerSqFt, 1.43, 0.001);

  var t5 = Tile.compute({
    mode: 'dims', dimUnit: 'ft', length: 10, width: 10, tileW: 12, tileH: 12, tileUnit: 'in',
    tilesPerBox: 10, joint: 0, jointUnit: 'in', thickness: 0.375, thickUnit: 'in', notch: 'q14'
  });
  eq('T5 no joint means no grout', t5.groutLb, 0);
  eq('T5 no grout bags', t5.groutBags, 0);

  ok('T6 rejects a zero area', !!Tile.compute({ mode: 'dims', length: 0, width: 5, tileW: 12, tileH: 12 }).error);
  ok('T7 rejects a zero tile', !!Tile.compute({ mode: 'dims', length: 5, width: 5, tileW: 0, tileH: 12 }).error);
  ok('T8 rejects an impossible joint', !!Tile.compute({ mode: 'dims', length: 5, width: 5, tileW: 12, tileH: 12, joint: 2, jointUnit: 'in' }).error);

  /* ---------------- 20. Sprayer tank mix ---------------- */
  var s1 = Sprayer.compute({
    tankSize: 4, tankUnit: 'gal', mode: 'per1000', rate: 1.5, galPer1000: 1.5,
    area: 10000, areaUnit: 'sqft'
  });
  near('S1 ounces per gallon', s1.ozPerGal, 1, 0.0001);
  near('S1 concentrate per tank', s1.concentrateOz, 4, 0.0001);
  near('S1 water per tank', s1.waterGal, 3.96875, 0.0001);
  near('S1 coverage per tank', s1.coverageSqFt, 2666.667, 0.01);
  eq('S1 tanks needed', s1.tanksNeeded, 4);
  near('S1 gallons of mix for the job', s1.gallonsNeeded, 15, 0.001);
  near('S1 total product', s1.totalConcentrateOz, 15, 0.001);
  near('S1 last tank is part-full', s1.lastTankGal, 3, 0.001);
  near('S1 last tank product', s1.lastTankConcentrateOz, 3, 0.001);
  near('S1 spare mix if every tank is filled', s1.leftoverGal, 1, 0.001);

  var s2 = Sprayer.compute({
    tankSize: 25, tankUnit: 'gal', mode: 'perAcre', rate: 32, gpa: 20,
    area: 0.25, areaUnit: 'ac'
  });
  near('S2 ounces per gallon', s2.ozPerGal, 1.6, 0.0001);
  near('S2 concentrate per tank', s2.concentrateOz, 40, 0.0001);
  near('S2 acres per tank', s2.coverageAcres, 1.25, 0.0001);
  near('S2 area in sq ft', s2.areaSqFt, 10890, 0.001);
  eq('S2 one tank covers the job', s2.tanksNeeded, 1);
  near('S2 gallons needed', s2.gallonsNeeded, 5, 0.001);
  near('S2 total product', s2.totalConcentrateOz, 8, 0.001);

  var s3 = Sprayer.compute({ tankSize: 2, tankUnit: 'gal', mode: 'ratio', ratioX: 32 });
  near('S3 1:32 ounces per gallon', s3.ozPerGal, 3.87879, 0.0001);
  near('S3 concentrate in 2 gallons', s3.concentrateOz, 7.75758, 0.0001);
  eq('S3 no area, no tank count', s3.tanksNeeded, null);

  var s4 = Sprayer.compute({ tankSize: 5, tankUnit: 'l', mode: 'mlPerL', rate: 5 });
  near('S4 millilitres per litre', s4.mlPerL, 5, 0.0001);
  near('S4 concentrate in ml', s4.concentrateMl, 25, 0.01);
  near('S4 tank in gallons', s4.tankGal, 1.32086, 0.0001);

  var s5 = Sprayer.compute({
    tankSize: 4, tankUnit: 'gal', mode: 'per1000', rate: 2, galPer1000: 1, area: 1, areaUnit: 'ha'
  });
  near('S5 hectares to sq ft', s5.areaSqFt, 107639.1, 0.5);
  ok('S5 several tanks for a hectare', s5.tanksNeeded > 1);

  ok('S6 rejects a zero rate', !!Sprayer.compute({ tankSize: 4, mode: 'perAcre', rate: 0, gpa: 20 }).error);
  ok('S7 rejects a zero tank', !!Sprayer.compute({ tankSize: 0, mode: 'perAcre', rate: 32, gpa: 20 }).error);
  ok('S8 rejects a zero GPA', !!Sprayer.compute({ tankSize: 4, mode: 'perAcre', rate: 32, gpa: 0 }).error);
  ok('S9 rejects a mix that is mostly product', !!Sprayer.compute({ tankSize: 4, mode: 'perGallon', rate: 300 }).error);


  /* ---------------- 21. Guitar chord diagrams ---------------- */
  var g0 = Chord.normalize({});
  eq('G0 six strings', g0.frets.length, 6);
  eq('G0 default fret window', g0.fretCount, 5);
  eq('G0 default start fret', g0.startFret, 1);
  eq('G0 default tuning', g0.tuning, 'standard');
  eq('G0 missing frets are muted', g0.frets[0], -1);
  eq('G0 fret count clamped up', Chord.normalize({ fretCount: 2 }).fretCount, 4);
  eq('G0 fret count clamped down', Chord.normalize({ fretCount: 9 }).fretCount, 6);
  eq('G0 start fret clamped up', Chord.normalize({ startFret: 0 }).startFret, 1);
  eq('G0 start fret kept up the neck', Chord.normalize({ startFret: 20 }).startFret, 20);
  eq('G0 start fret clamped down to the last fret', Chord.normalize({ startFret: 99 }).startFret, 24);
  eq('G0 finger clamped', Chord.normalize({ fingers: [9, -2, 0, 0, 0, 0] }).fingers[0], 4);
  eq('G0 finger floor', Chord.normalize({ fingers: [9, -2, 0, 0, 0, 0] }).fingers[1], 0);
  eq('G0 unknown tuning falls back', Chord.normalize({ tuning: 'banjo' }).tuning, 'standard');
  eq('G0 window slides up to the highest dot', Chord.normalize({ frets: [-1, -1, -1, -1, -1, 9] }).startFret, 5);
  eq('G0 window slides down to a low dot', Chord.normalize({ frets: [2, -1, -1, -1, -1, -1], startFret: 7 }).startFret, 2);
  /* A dot above fret 16 used to be clamped out of the window and vanish. */
  var highWindow = Chord.normalize({ frets: [17, -1, -1, -1, -1, -1], fretCount: 4, startFret: 12 });
  eq('G0 high dot slides the window', highWindow.startFret, 14);
  eq('G0 high dot is drawn', Chord.layout(highWindow).dots.length, 1);
  eq('G0 high dot keeps its fret', Chord.layout(highWindow).dots[0].fret, 17);
  eq('G0 fret 24 is drawable', Chord.layout(Chord.normalize({ frets: [24, -1, -1, -1, -1, -1], fretCount: 5, startFret: 1 })).dots[0].fret, 24);

  var cPreset = Chord.fromPreset('C');
  eq('G1 C preset first string muted', cPreset.frets[0], -1);
  eq('G1 C preset finger on the fifth string', cPreset.fingers[4], 1);
  eq('G1 missing preset returns null', Chord.fromPreset('H13'), null);
  eq('G1 preset name kept', Chord.fromPreset('Am').name, 'Am');

  near('G2 low E third fret is G', Chord.noteAtFret('standard', 0, 3).midi, 43, 0);
  eq('G2 high E open is E', Chord.noteAtFret('standard', 5, 0).name, 'E');
  eq('G2 drop D first string is D', Chord.noteAtFret('dropd', 0, 0).name, 'D');
  eq('G2 DADGAD fifth string is A', Chord.noteAtFret('dadgad', 4, 0).name, 'A');
  eq('G2 note octave', Chord.noteAtFret('standard', 0, 0).octave, 2);

  var cL = Chord.layout(cPreset);
  eq('G3 C has three dots', cL.dots.length, 3);
  eq('G3 C has two open strings', cL.markers.filter(function (m) { return m.type === 'open'; }).length, 2);
  eq('G3 C has one muted string', cL.markers.filter(function (m) { return m.type === 'mute'; }).length, 1);
  eq('G3 six string positions', cL.stringX.length, 6);
  eq('G3 first string at the left pad', cL.stringX[0], cL.padX);
  ok('G3 strings are evenly spaced', Math.abs((cL.stringX[1] - cL.stringX[0]) - (cL.stringX[5] - cL.stringX[4])) < 1e-9);
  eq('G3 fret lines one more than frets', cL.fretY.length, cPreset.fretCount + 1);
  eq('G3 dot on the second string at fret 3', cL.dots.filter(function (d) { return d.string === 1; })[0].fret, 3);
  near('G3 dot sits between fret lines', cL.dots.filter(function (d) { return d.string === 1; })[0].y,
    cL.board.y + cL.fretGap * 2.5, 1e-9);
  eq('G3 dot names its note', cL.dots.filter(function (d) { return d.string === 1; })[0].note, 'C');
  eq('G3 click zones cover every fret cell', cL.cells.length, 6 * (cPreset.fretCount + 1));
  eq('G3 open zone marks the string', cL.cells[0].kind, 'open');
  ok('G3 the title clears the open and mute markers', cL.markers[0].y - cL.titleY >= 28);
  ok('G3 the board starts below the markers', cL.board.y - cL.markers[0].y >= 12);

  var fL = Chord.layout(Chord.fromPreset('F'));
  eq('G4 F has six dots', fL.dots.length, 6);
  eq('G4 F draws one barre', fL.bars.length, 1);
  eq('G4 barre covers three strings', fL.bars[0].strings, 3);
  ok('G4 barre spans the outer strings', fL.bars[0].x2 > fL.bars[0].x1);

  var svgC = Chord.buildSvg(cPreset, {});
  ok('G5 svg root', svgC.indexOf('<svg') === 0);
  ok('G5 svg closes', svgC.indexOf('</svg>') > 0);
  ok('G5 svg aria label names the chord', svgC.indexOf('aria-label="C guitar chord diagram"') > 0);
  ok('G5 svg draws finger numbers', svgC.indexOf('>1<') > 0);
  eq('G5 svg circles match dots plus open strings', (svgC.match(/<circle/g) || []).length, 3 + 2);
  var svgNoTuning = Chord.buildSvg(cPreset, { showTuning: false });
  ok('G5 tuning can be hidden', svgNoTuning.length < svgC.length);
  var svgWell = Chord.buildSvg(cPreset, { width: 400, fretGap: 60 });
  ok('G5 width option honoured', svgWell.indexOf('viewBox="0 0 400') === 0 || svgWell.indexOf('viewBox="0 0 400') > 0);
  ok('G5 toText lists the frets', Chord.toText(cPreset).indexOf('[x 3 2 0 1 0]') > 0);
  eq('G5 export palette is dark ink', Chord.PALETTE_EXPORT.ink, '#101828');

  var g6 = Chord.normalize({ frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], name: '  Cmaj  ', fretCount: 4 });
  eq('G6 name trimmed length kept', g6.name, '  Cmaj  ');
  eq('G6 four-fret window keeps low dots', g6.startFret, 1);

  /* ---------------- 22. Seating chart ---------------- */
  var roster = Seating.parseRoster('Alice, Family, Chicken\nBob, Family, Beef\n\n# a comment\nCara, Work');
  eq('S0 roster lines', roster.guests.length, 3);
  eq('S0 group parsed', roster.guests[0].group, 'Family');
  eq('S0 meal parsed', roster.guests[1].meal, 'Beef');
  eq('S0 missing meal is empty', roster.guests[2].meal, '');
  eq('S0 comment ignored', roster.warnings.length, 0);
  var quoted = Seating.parseRoster('"Smith, Jr., Robert", Family, Fish');
  eq('S0 quoted comma survives', quoted.guests[0].name, 'Smith, Jr., Robert');
  eq('S0 quoted group still read', quoted.guests[0].group, 'Family');
  var tabbed = Seating.parseRoster('Dana\tWork\tVegetarian');
  eq('S0 tab separated', tabbed.guests[0].group, 'Work');
  var dupe = Seating.parseRoster('Eve\nEve');
  eq('S0 duplicate kept', dupe.guests.length, 2);
  ok('S0 duplicate warned', dupe.warnings.length === 1);
  eq('S0 blank name skipped', Seating.parseRoster(', Group').guests.length, 0);
  ok('S0 blank name warned', Seating.parseRoster(', Group').warnings.length === 1);

  var t0 = Seating.makeTable('Table 1', 8, 'round', 500, 310);
  eq('S1 default seats', t0.seats, 8);
  eq('S1 seats floored at two', Seating.makeTable('x', 1).seats, 2);
  eq('S1 seats capped at sixteen', Seating.makeTable('x', 40).seats, 16);
  eq('S1 unknown shape becomes round', Seating.makeTable('x', 6, 'oval').shape, 'round');
  var roundPos = Seating.seatPositions(t0);
  eq('S1 one position per seat', roundPos.length, 8);
  ok('S1 seat one is above the table', roundPos[0].y < t0.y);
  near('S1 seat one is centred horizontally', roundPos[0].x, t0.x, 1e-9);
  var rectPos = Seating.seatPositions(Seating.makeTable('R', 6, 'rect', 300, 200));
  eq('S1 rectangular seats', rectPos.length, 6);
  ok('S1 rectangular seat stays near the table', Math.abs(rectPos[0].x - 300) < 120);

  var plan = Seating.samplePlan();
  eq('S2 sample guests', plan.guests.length, 20);
  eq('S2 sample tables', plan.tables.length, 6);
  var arranged = Seating.autoArrange(plan.guests, plan.tables, {});
  eq('S2 everyone seated', Object.keys(arranged.placed).length, 20);
  eq('S2 nobody left over', arranged.unseated.length, 0);
  eq('S2 no warnings', arranged.warnings.length, 0);
  var groupTables = {};
  plan.guests.forEach(function (g) {
    var p = arranged.placed[g.id];
    (groupTables[g.group] = groupTables[g.group] || {})[p.tableId] = true;
  });
  ok('S2 each group sits at one table', Object.keys(groupTables).every(function (k) { return Object.keys(groupTables[k]).length === 1; }));
  ok('S2 no seat is used twice', (function () {
    var seen = {};
    return Object.keys(arranged.placed).every(function (id) {
      var p = arranged.placed[id], key = p.tableId + ':' + p.seat;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  })());

  var togetherPlan = Seating.samplePlan();
  var together = Seating.autoArrange(togetherPlan.guests, togetherPlan.tables, {
    keepTogether: [['Alice Nguyen', 'Ben Nguyen']], keepApart: [['Alice Nguyen', 'Frank Park']]
  });
  var byNameS = {};
  togetherPlan.guests.forEach(function (g) { byNameS[g.name] = g; });
  eq('S3 sit-together pair shares a table',
    together.placed[byNameS['Alice Nguyen'].id].tableId, together.placed[byNameS['Ben Nguyen'].id].tableId);
  ok('S3 keep-apart pair is separated',
    together.placed[byNameS['Alice Nguyen'].id].tableId !== together.placed[byNameS['Frank Park'].id].tableId);

  var small = Seating.samplePlan();
  small.tables = [Seating.makeTable('Only', 4, 'round', 500, 300)];
  var overflow = Seating.autoArrange(small.guests, small.tables, {});
  eq('S4 four seats hold four guests', Object.keys(overflow.placed).length, 4);
  eq('S4 the rest are unseated', overflow.unseated.length, 16);
  ok('S4 capacity warning raised', overflow.warnings.length > 0);

  var locked = Seating.samplePlan();
  var firstGuest = locked.guests[0];
  Seating.placeGuest(locked.guests, locked.tables, firstGuest.id, locked.tables[3].id, 2);
  var lockedResult = Seating.autoArrange(locked.guests, locked.tables, {});
  eq('S5 hand-placed guest stays put', lockedResult.placed[firstGuest.id].tableId, locked.tables[3].id);
  eq('S5 hand-placed seat stays put', lockedResult.placed[firstGuest.id].seat, 2);

  var swap = Seating.samplePlan();
  var a1 = swap.guests[0], b1 = swap.guests[1];
  Seating.placeGuest(swap.guests, swap.tables, a1.id, swap.tables[0].id, 0);
  Seating.placeGuest(swap.guests, swap.tables, b1.id, swap.tables[0].id, 0);
  eq('S6 one guest per seat: newcomer wins', a1.tableId, '');
  eq('S6 newcomer seated', b1.seat, 0);
  eq('S6 out-of-range seat rejected', Seating.placeGuest(swap.guests, swap.tables, a1.id, swap.tables[0].id, 99), false);
  Seating.unassign(swap.guests, b1.id);
  eq('S6 unassign clears the table', b1.tableId, '');

  var csv = Seating.toCsv(Seating.samplePlan().guests, Seating.samplePlan().tables);
  ok('S7 csv header', csv.indexOf('Table,Seat,Name,Group,Meal') === 0);
  eq('S7 csv row per guest plus header and empty tables', csv.trim().split('\n').length, 1 + 20 + 6);
  var csvQuote = Seating.toCsv([Seating.makeGuest('Smith, Jr.', 'Family', 'Fish')], [Seating.makeTable('T', 4)]);
  ok('S7 csv quotes a comma', csvQuote.indexOf('"Smith, Jr."') > 0);

  var printed = Seating.printModel(Seating.samplePlan().guests, Seating.samplePlan().tables);
  eq('S8 print has every table', printed.tables.length, 6);
  eq('S8 print lists every seat of a table', printed.tables[0].rows.length, 8);
  eq('S8 empty seats are flagged', printed.tables[0].rows.filter(function (r) { return r.empty; }).length, 8);
  eq('S8 alphabetical index counts seated guests', printed.alphabetical.length, 0);
  eq('S8 unseated list counts the rest', printed.unseated.length, 20);

  var statsPlan = Seating.samplePlan();
  var st = Seating.stats(statsPlan.guests, statsPlan.tables);
  eq('S9 guest count', st.guests, 20);
  eq('S9 seat count', st.seats, 48);
  eq('S9 free seats', st.free, 48);

  var roundTrip = Seating.deserialize(Seating.serialize(plan.guests, plan.tables, { keepTogether: [['Alice Nguyen', 'Ben Nguyen']] }));
  eq('S10 round trip guests', roundTrip.guests.length, 20);
  eq('S10 round trip tables', roundTrip.tables.length, 6);
  eq('S10 round trip rules', roundTrip.rules.keepTogether.length, 1);
  eq('S10 round trip table geometry', roundTrip.tables[0].seats, 8);

  var conflictPlan = Seating.samplePlan();
  var cn = {};
  conflictPlan.guests.forEach(function (g) { cn[g.name] = g; });
  Seating.placeGuest(conflictPlan.guests, conflictPlan.tables, cn['Alice Nguyen'].id, conflictPlan.tables[0].id, 0);
  Seating.placeGuest(conflictPlan.guests, conflictPlan.tables, cn['Frank Park'].id, conflictPlan.tables[0].id, 1);
  Seating.placeGuest(conflictPlan.guests, conflictPlan.tables, cn['Ben Nguyen'].id, conflictPlan.tables[1].id, 0);
  var conflicts = Seating.checkRules(conflictPlan.guests, conflictPlan.tables, {
    keepTogether: [['Alice Nguyen', 'Ben Nguyen']], keepApart: [['Alice Nguyen', 'Frank Park']]
  });
  eq('S11 both rule conflicts found', conflicts.length, 2);
  ok('S11 conflict names the pair', conflicts[0].message.indexOf('Alice') >= 0 || conflicts[1].message.indexOf('Alice') >= 0);

  /* ---------------- 23. Printable grid ---------------- */
  var a4 = Grid.compute({ paper: 'a4', cell: 'mm5', margin: 5, guideEvery: 5 });
  eq('P0 A4 five-mm columns', a4.cols, 40);
  eq('P0 A4 five-mm rows', a4.rows, 57);
  eq('P0 total cells', a4.totalCells, 2280);
  near('P0 content width', a4.contentW, 200, 0.01);
  near('P0 content height', a4.contentH, 285, 0.01);
  near('P0 horizontal slack is zero', a4.slackX, 0, 0.01);
  near('P0 vertical slack is shared', a4.slackY, 2, 0.01);
  near('P0 left offset is the margin', a4.offsetX, 5, 0.01);
  near('P0 top offset is margin plus half the slack', a4.offsetY, 6, 0.01);
  eq('P0 guide count across', a4.guidesX.length, 7);
  eq('P0 guide count down', a4.guidesY.length, 11);
  near('P0 centre x', a4.centerX, 105, 0.01);

  var a4m10 = Grid.compute({ paper: 'a4', cell: 'mm5', margin: 10 });
  eq('P1 bigger margin fewer columns', a4m10.cols, 38);
  eq('P1 bigger margin fewer rows', a4m10.rows, 55);
  var land = Grid.compute({ paper: 'a4', cell: 'mm5', margin: 5, orientation: 'landscape' });
  eq('P1 landscape swaps columns', land.cols, 57);
  eq('P1 landscape swaps rows', land.rows, 40);
  eq('P1 landscape paper width', land.paperW, 297);

  var letter = Grid.compute({ paper: 'letter', cell: 'in4', margin: 10 });
  eq('P2 letter quarter-inch columns', letter.cols, 30);
  eq('P2 letter quarter-inch rows', letter.rows, 40);
  near('P2 quarter inch in mm', letter.cell, 6.35, 0.0001);

  var aida = Grid.compute({ paper: 'a4', cell: 'aida14', margin: 5, gridType: 'aida' });
  eq('P3 aida 14 columns', aida.cols, 110);
  eq('P3 aida 14 rows', aida.rows, 158);
  eq('P3 aida count reported', aida.count, 14);
  eq('P3 stitch total', aida.stitchCount, 110 * 158);
  near('P3 aida cell', aida.cell, 1.8143, 0.001);
  var aida18 = Grid.compute({ paper: 'a4', cell: 'aida18', margin: 5 });
  ok('P3 18-count fits more stitches', aida18.cols > aida.cols);

  var custom = Grid.compute({ paper: 'a5', cell: 'custom', customValue: 3, customUnit: 'mm', margin: 2 });
  eq('P4 custom 3 mm columns', custom.cols, 48);
  eq('P4 custom 3 mm rows', custom.rows, 68);
  var inchCustom = Grid.compute({ paper: 'a5', cell: 'custom', customValue: 0.25, customUnit: 'in', margin: 2 });
  near('P4 custom quarter inch', inchCustom.cell, 6.35, 0.0001);

  ok('P5 margin too large is an error', !!Grid.compute({ paper: 'a4', cell: 'mm10', margin: 120 }).error);
  ok('P5 zero cell is an error', !!Grid.compute({ paper: 'a4', cell: 'custom', customValue: 0 }).error);
  ok('P5 cell bigger than paper is an error', !!Grid.compute({ paper: 'a5', cell: 'custom', customValue: 500 }).error);
  eq('P5 guide off', Grid.compute({ paper: 'a4', cell: 'mm5', margin: 5, guideEvery: 0 }).guidesX.length, 0);
  eq('P5 ten-cell guides', Grid.compute({ paper: 'a4', cell: 'mm5', margin: 5, guideEvery: 10 }).guidesX.length, 3);
  eq('P5 unknown paper falls back to A4', Grid.compute({ paper: 'tabloid', cell: 'mm5' }).paper, 'a4');

  var svgA4 = Grid.buildSvg({ paper: 'a4', cell: 'mm5', margin: 5, guideEvery: 5, centerMarks: false });
  ok('P6 svg is millimetres wide', svgA4.indexOf('width="210mm"') > 0);
  ok('P6 svg is millimetres tall', svgA4.indexOf('height="297mm"') > 0);
  ok('P6 svg viewBox is in mm', svgA4.indexOf('viewBox="0 0 210 297"') > 0);
  eq('P6 one line per column plus one', (svgA4.match(/<line/g) || []).length, 41 + 58);
  var dotGrid = Grid.buildSvg({ paper: 'a4', cell: 'dot5', margin: 5, guideEvery: 5, centerMarks: false });
  eq('P6 dot grid draws a dot per intersection', (dotGrid.match(/<circle/g) || []).length, 41 * 58);
  eq('P6 dot grid draws no grid lines', (dotGrid.match(/<line/g) || []).length, 0);
  ok('P6 line colour applied', svgA4.indexOf('#334155') > 0 || svgA4.indexOf('stroke=') > 0);
  ok('P6 numbers printed', svgA4.indexOf('>10</text>') > 0);
  var noNumbers = Grid.buildSvg({ paper: 'a4', cell: 'mm5', margin: 5, showNumbers: false, centerMarks: false });
  ok('P6 numbers can be turned off', noNumbers.length < svgA4.length);
  var withMarks = Grid.buildSvg({ paper: 'a4', cell: 'mm5', margin: 5, centerMarks: true });
  ok('P6 centre markers add geometry', withMarks.length > noNumbers.length);
  var aidaSvg = Grid.buildSvg({ paper: 'a4', cell: 'aida14', margin: 5, gridType: 'aida', centerMarks: false });
  eq('P6 aida holes drawn', (aidaSvg.match(/<circle/g) || []).length, 111 * 159);

  var sum = Grid.summary({ paper: 'a4', cell: 'mm5', margin: 5 });
  eq('P7 summary headline', sum.headline, '40 × 57 cells');
  ok('P7 summary detail names the paper', sum.detail.indexOf('A4') === 0);

  /* ---------------- 24. Morse, Braille and NATO ---------------- */
  eq('M0 SOS in Morse', Signal.textToMorse('SOS'), '... --- ...');
  eq('M0 words separated by a slash', Signal.textToMorse('HI ME'), '.... .. / -- .');
  eq('M0 lowercase handled', Signal.textToMorse('sos'), '... --- ...');
  eq('M0 digits', Signal.textToMorse('10'), '.---- -----');
  eq('M0 punctuation', Signal.textToMorse('?'), '..--..');
  eq('M0 unknown becomes a question mark code', Signal.textToMorse('~'), '..--..');
  eq('M0 decode SOS', Signal.morseToText('... --- ...'), 'SOS');
  eq('M0 decode a phrase', Signal.morseToText('.... .. / -- .'), 'HI ME');
  eq('M0 decode long gaps as word breaks', Signal.morseToText('.... ..   -- .'), 'HI ME');
  eq('M0 decode typographic dots', Signal.morseToText('··· −−− ···'), 'SOS');
  eq('M0 decode unknown code', Signal.morseToText('........'), '?');
  eq('M0 round trip', Signal.morseToText(Signal.textToMorse('HELLO WORLD')), 'HELLO WORLD');

  eq('M0 catch a mistyped letter J', Signal.textToMorse('J'), '.---.');
  eq('M0 decode J', Signal.morseToText('.---.'), 'J');
  eq('M0 equals sign is dash dot dot dot dash', Signal.MORSE['='], '-...-');
  eq('M0 decode equals sign', Signal.morseToText('-...-'), '=');
  eq('M0 decode a callsign with J', Signal.morseToText(Signal.textToMorse('J1')), 'J1');
  /* Every character in the table must survive its own code: a duplicate pattern
     (two characters with the same dots) would decode to the wrong one here. */
  eq('M0 every Morse character round-trips', (function () {
    var bad = [];
    Object.keys(Signal.MORSE).forEach(function (ch) {
      if (Signal.morseToText(Signal.textToMorse(ch)) !== ch) bad.push(ch);
    });
    return bad.join('') || 'all';
  })(), 'all');

  eq('M1 braille a', Signal.textToBraille('a'), '\u2801');
  eq('M1 braille abc', Signal.textToBraille('abc'), '\u2801\u2803\u2809');
  eq('M1 braille z', Signal.textToBraille('z'), '\u2835');
  eq('M1 capital sign', Signal.textToBraille('A'), '\u2820\u2801');
  eq('M1 number sign', Signal.textToBraille('42'), '\u283c\u2819\u2803');
  eq('M1 one number sign for a run', (Signal.textToBraille('123').match(/\u283c/g) || []).length, 1);
  eq('M1 decode braille', Signal.brailleToText('\u2801\u2803\u2809'), 'abc');
  eq('M1 decode capital', Signal.brailleToText('\u2820\u2801'), 'A');
  eq('M1 decode number sign', Signal.brailleToText('\u283c\u2819\u2803'), '42');
  eq('M1 braille round trip', Signal.brailleToText(Signal.textToBraille('Hello 42')), 'Hello 42');
  eq('M1 braille round trip with punctuation', Signal.brailleToText(Signal.textToBraille('The end.')), 'The end.');
  ok('M1 space kept', Signal.textToBraille('a b').indexOf(' ') > 0);
  eq('M1 unknown character becomes a question mark', Signal.textToBraille('☃'), '?');
  eq('M1 capital indicator can be turned off', Signal.textToBraille('A', { capitalIndicator: false }), '\u2801');
  eq('M1 dollar sign is two cells', Signal.textToBraille('$'), '\u2808\u280e');
  eq('M1 open parenthesis is dots 5 then 126', Signal.textToBraille('(', { capitalIndicator: false }), '\u2810\u2823');
  eq('M1 close parenthesis is dots 5 then 345', Signal.textToBraille(')'), '\u2810\u281c');
  eq('M1 decode dollar sign', Signal.brailleToText('\u2808\u280e'), '$');
  eq('M1 decode close parenthesis', Signal.brailleToText('\u2810\u281c'), ')');
  eq('M1 brackets and money round trip', Signal.brailleToText(Signal.textToBraille('($5)')), '($5)');
  /* Each sign must decode back to itself: parentheses that shared one cell used
     to come back as "(" whichever one was typed. */
  eq('M1 every Braille character round-trips', (function () {
    var bad = [];
    Object.keys(Signal.BRAILLE_DOTS).forEach(function (ch) {
      var back = Signal.brailleToText(Signal.textToBraille(ch, { capitalIndicator: false }));
      if (back.toUpperCase() !== ch.toUpperCase()) bad.push(ch + ':' + back);
    });
    return bad.join(' ') || 'all';
  })(), 'all');

  eq('M2 NATO letters', Signal.textToNato('ab'), 'Alpha Bravo');
  eq('M2 NATO digits', Signal.textToNato('12'), 'One Two');
  eq('M2 NATO word break', Signal.textToNato('a b'), 'Alpha / Bravo');
  eq('M2 NATO juliett spelling', Signal.textToNato('j'), 'Juliett');

  var t20 = Signal.timing(20);
  near('M3 20 wpm unit', t20.unit, 60, 1e-9);
  near('M3 20 wpm dash', t20.dash, 180, 1e-9);
  near('M3 20 wpm letter gap', t20.letterGap, 180, 1e-9);
  near('M3 20 wpm word gap', t20.wordGap, 420, 1e-9);
  near('M3 invalid speed falls back to 18', Signal.timing(0).unit, 1200 / 18, 1e-9);
  near('M3 speed is capped at 60', Signal.timing(200).unit, 20, 1e-9);

  var sos = Signal.encode('SOS', { wpm: 20, freq: 700 });
  eq('M4 three letters marked', sos.marks.length, 3);
  near('M4 letter one starts at zero', sos.marks[0].start, 0, 1e-9);
  near('M4 letter one lasts five units', sos.marks[0].end, 300, 1e-9);
  near('M4 letter two starts after a three-unit letter gap', sos.marks[1].start, 480, 1e-9);
  near('M4 total duration is 27 units at 60 ms', sos.durationMs, 1620, 1);
  ok('M4 audio starts with a tone', sos.segments[0].tone === true);
  ok('M4 dash is three times a dot', (function () {
    var tones = sos.segments.filter(function (s) { return s.tone; });
    return Math.abs(tones[3].ms - tones[0].ms * 3) < 1e-9;
  })());

  var wav = Signal.buildWav(sos, { sampleRate: 22050 });
  eq('M5 wav length matches samples', wav.bytes.length, 44 + wav.samples * 2);
  eq('M5 riff tag', String.fromCharCode(wav.bytes[0], wav.bytes[1], wav.bytes[2], wav.bytes[3]), 'RIFF');
  eq('M5 wave tag', String.fromCharCode(wav.bytes[8], wav.bytes[9], wav.bytes[10], wav.bytes[11]), 'WAVE');
  eq('M5 fmt chunk', String.fromCharCode(wav.bytes[12], wav.bytes[13], wav.bytes[14], wav.bytes[15]), 'fmt ');
  eq('M5 data chunk', String.fromCharCode(wav.bytes[36], wav.bytes[37], wav.bytes[38], wav.bytes[39]), 'data');
  eq('M5 16-bit mono', wav.bytes[22], 1);
  eq('M5 header size field', wav.bytes[4] | (wav.bytes[5] << 8) | (wav.bytes[6] << 16) | (wav.bytes[7] << 24), 36 + wav.samples * 2);
  eq('M5 sample rate field', wav.bytes[24] | (wav.bytes[25] << 8) | (wav.bytes[26] << 16) | (wav.bytes[27] << 24), 22050);
  ok('M5 data uri prefix', wav.dataUri.indexOf('data:audio/wav;base64,') === 0);
  ok('M5 audio is not silent', (function () {
    for (var i = 44; i < Math.min(wav.bytes.length, 400); i += 2) {
      if (wav.bytes[i] !== 0 || wav.bytes[i + 1] !== 0) return true;
    }
    return false;
  })());

  var analysis = Signal.analyse('SOS');
  eq('M6 characters', analysis.characters, 3);
  eq('M6 dots', analysis.dots, 6);
  eq('M6 dashes', analysis.dashes, 3);
  eq('M6 words', analysis.words, 1);
  ok('M6 duration is positive', analysis.seconds > 0);


  /* ---------------- 25. Procion MX immersion dyeing ---------------- */
  var p1 = Procion.compute({ weight: 100, weightUnit: 'g', dos: 2, form: 'powder', liquor: 20 });
  near('P1 dye for 100 g at 2%', p1.dyeG, 2, 1e-9);
  near('P1 water at 20:1', p1.waterMl, 2000, 1e-9);
  near('P1 water in litres', p1.waterL, 2, 1e-9);
  near('P1 salt at 0.5 g/g', p1.saltG, 50, 1e-9);
  near('P1 soda ash at 0.09 g/g', p1.sodaG, 9, 1e-9);
  near('P1 4% stock volume', p1.stockMl, 50, 1e-9);
  eq('P1 powder leaves the whole bath as water', p1.plainWaterMl, p1.waterMl);

  var p2 = Procion.compute({ weight: 370, weightUnit: 'g', dos: 5, form: 'stock', stockPct: 4, liquor: 20, deep: false });
  near('P2 dye for 370 g at 5%', p2.dyeG, 18.5, 1e-9);
  near('P2 4% stock volume is 462.5 ml', p2.stockMl, 462.5, 1e-9);
  near('P2 water', p2.waterMl, 7400, 1e-9);
  near('P2 salt at the flat rate', p2.saltG, 185, 1e-9);
  near('P2 soda ash', p2.sodaG, 33.3, 1e-9);
  near('P2 stock counts toward the bath', p2.plainWaterMl, 7400 - 462.5, 1e-9);
  var p2b = Procion.compute({ weight: 370, weightUnit: 'g', dos: 5, form: 'stock', stockPct: 4, liquor: 20 });
  near('P2 a 5% shade doubles the salt by default', p2b.saltG, 370, 1e-9);

  var p3 = Procion.compute({
    weight: 370, dos: 5, form: 'stock', stockPct: 4,
    colors: [{ name: 'Sun Yellow', parts: 0.5 }, { name: 'Mixing Blue', parts: 2 }, { name: 'Mixing Red', parts: 1.5 }]
  });
  eq('P3 three colours', p3.colors.length, 3);
  near('P3 yellow share', p3.colors[0].sharePct, 12.5, 1e-9);
  near('P3 blue share', p3.colors[1].sharePct, 50, 1e-9);
  near('P3 red share', p3.colors[2].sharePct, 37.5, 1e-9);
  near('P3 yellow grams', p3.colors[0].grams, 2.3125, 1e-9);
  near('P3 blue grams', p3.colors[1].grams, 9.25, 1e-9);
  near('P3 red grams', p3.colors[2].grams, 6.9375, 1e-9);
  near('P3 yellow stock ml', p3.colors[0].ml, 57.8125, 1e-9);
  near('P3 parts add up to the whole dye', p3.colors[0].grams + p3.colors[1].grams + p3.colors[2].grams, p3.dyeG, 1e-9);
  var p3b = Procion.compute({ weight: 100, dos: 2, colors: [{ name: 'A', parts: 0 }, { name: '', parts: 0 }] });
  eq('P3 empty rows fall back to one colour', p3b.colors.length, 1);
  near('P3 fallback keeps the whole dye', p3b.colors[0].grams, p3b.dyeG, 1e-9);

  var p4 = Procion.compute({ weight: 100, dos: 8, form: 'powder' });
  eq('P4 black 8% doubles the salt', p4.saltFactor, 1);
  near('P4 black salt', p4.saltG, 100, 1e-9);
  ok('P4 deep shade is flagged', p4.saltExtra === true);
  var p4b = Procion.compute({ weight: 100, dos: 2, form: 'powder', deep: true });
  eq('P4 turquoise at 2% with the box ticked doubles the salt', p4b.saltFactor, 1);
  var p4c = Procion.compute({ weight: 100, dos: 2, form: 'powder', deep: false });
  eq('P4 medium 2% with the box clear keeps the salt', p4c.saltFactor, 0.5);
  near('P4 medium salt', p4c.saltG, 50, 1e-9);
  var p4d = Procion.compute({ weight: 100, dos: 4, form: 'powder' });
  eq('P4 a 4% shade doubles the salt by default', p4d.saltFactor, 1);
  var p4e = Procion.compute({ weight: 100, dos: 4, form: 'powder', deep: false });
  eq('P4 unticking the box keeps the flat salt at 4%', p4e.saltFactor, 0.5);
  near('P4 unticked salt', p4e.saltG, 50, 1e-9);

  ok('P5 rejects zero fabric weight', !!Procion.compute({ weight: 0, dos: 2 }).error);
  ok('P5 rejects an empty fabric weight', !!Procion.compute({ weight: '', dos: 2 }).error);
  ok('P5 rejects zero depth of shade', !!Procion.compute({ weight: 100, dos: 0 }).error);
  ok('P5 rejects an empty depth of shade', !!Procion.compute({ weight: 100, dos: '' }).error);
  ok('P5 rejects a shade above what the fibre can take', !!Procion.compute({ weight: 100, dos: 25 }).error);
  ok('P5 rejects a stock stronger than 10%', !!Procion.compute({ weight: 100, dos: 2, form: 'stock', stockPct: 20 }).error);
  near('P5 no numbers leak out with the error', Procion.compute({ weight: 100, dos: 0 }).dyeG === undefined ? 1 : 0, 1, 0);

  near('P6 a pound is 453.59237 g', Procion.compute({ weight: 1, weightUnit: 'lb', dos: 2 }).weightG, 453.59237, 1e-9);
  near('P6 sixteen ounces is a pound', Procion.compute({ weight: 16, weightUnit: 'oz', dos: 2 }).weightG, 453.59237, 1e-6);
  near('P6 a pound at 8% doubles the salt', Procion.compute({ weight: 1, weightUnit: 'lb', dos: 8 }).saltG, 453.59237, 1e-6);

  var p7 = Procion.compute({ weight: 453.59237, dos: 8, form: 'stock', stockPct: 4, liquor: 25 });
  near('P7 Jacquard 25:1 bath', p7.waterL, 11.3398, 0.001);
  near('P7 black 8% dye', p7.dyeG, 36.287, 0.001);
  near('P7 stock volume', p7.stockMl, 907.18, 0.01);

  var p8 = Procion.compute({ weight: 100, dos: 4, form: 'stock', stockPct: 8 });
  near('P8 8% stock halves the volume', p8.stockMl, 50, 1e-9);
  near('P8 the dye is the same in either form', p8.dyeG, Procion.compute({ weight: 100, dos: 4 }).dyeG, 1e-9);

  var p9 = Procion.compute({ weight: 100, dos: 2, liquor: '' });
  eq('P9 a blank liquor ratio falls back to 20:1', p9.liquor, 20);
  ok('P9 the fallback is noted', p9.notes.length > 0);
  near('P9 fallback water', p9.waterMl, 2000, 1e-9);

  var p10 = Procion.compute({ weight: 100, dos: 2 });
  near('P10 cups of salt are approximate grams', p10.saltCups, 50 / 273, 1e-9);
  near('P10 tablespoons of soda ash', p10.sodaTbsp, 9 / 14, 1e-9);
  eq('P10 a plain shade has no colours to split', p10.colors.length, 1);
  eq('P10 the default colour is unnamed', p10.colors[0].name, 'Dye');


  return { pass: pass, fails: fails };
}

if (typeof module === 'object' && module.exports) module.exports = { runAll: runAll };
