#!/usr/bin/env python3
"""Independent verification for all 25 tools.

Expected values are calculated here, in Python, from the published formula and
the raw inputs — not from the module's own intermediate numbers. Where a tool
claims an inverse (battery target capacity, eDPI sensitivities, stair risers,
seller break-even), the inverse is fed back through the forward calculation to
prove it lands on the requested target. Boundary inputs (0, 100 %, negative,
oversized) are exercised too: the result must be an error or a finite number,
never NaN or Infinity.
"""
import json
import math
import pathlib
import sys

try:
    import quickjs
except ImportError:
    sys.exit("quickjs is not installed. Run: pip3 install quickjs")

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODULES = [
    ("calc-concrete.js", "Concrete"), ("calc-seller.js", "Seller"), ("calc-sens.js", "Sens"),
    ("calc-trucking.js", "Trucking"), ("calc-gravel.js", "Gravel"), ("calc-cobra.js", "Cobra"),
    ("calc-ev.js", "Ev"), ("calc-stair.js", "Stair"), ("calc-battery.js", "Battery"),
    ("calc-streamer.js", "Streamer"), ("calc-print3d.js", "Print3D"), ("exif-scan.js", "Exif"),
    ("calc-generator.js", "Generator"), ("calc-towing.js", "Towing"), ("calc-aquarium.js", "Aquarium"),
    ("calc-pool.js", "Pool"), ("calc-dcwire.js", "DcWire"), ("calc-epoxy.js", "Epoxy"),
    ("calc-tile.js", "Tile"), ("calc-sprayer.js", "Sprayer"), ("calc-procion.js", "Procion"),
    ("guitar-chord.js", "Chord"),
    ("seating-plan.js", "Seating"), ("grid-paper.js", "Grid"), ("signal-codec.js", "Signal"),
]
parts = []
for name, var in MODULES:
    src = (ROOT / "assets/js" / name).read_text(encoding="utf-8")
    parts.append("var module = {exports: {}};\n" + src + f"\nvar {var} = module.exports;\n")
ctx = quickjs.Context()
ctx.eval("".join(parts))

passed = 0
fails = []


def near(name, actual, expected, tol=0.005):
    global passed
    ok = isinstance(actual, (int, float)) and math.isfinite(actual) and abs(actual - expected) <= tol
    if ok:
        passed += 1
    else:
        fails.append(f"{name}: expected {expected}, got {actual}")


def eq(name, actual, expected):
    global passed
    if actual == expected:
        passed += 1
    else:
        fails.append(f"{name}: expected {expected!r}, got {actual!r}")


def ok(name, cond, detail=""):
    global passed
    if cond:
        passed += 1
    else:
        fails.append(f"{name}{(': ' + detail) if detail else ''}")


def run(expr):
    # JSON.stringify would otherwise silently map NaN and infinities to null.
    checked = """
    function (key, value) {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Non-finite calculation result at key: ' + key);
      }
      return value;
    }
    """
    try:
        return json.loads(ctx.eval("JSON.stringify((" + expr + "), " + checked + ")"))
    except quickjs.JSException as exc:
        raise AssertionError(f"JavaScript result validation failed for {expr}: {exc}") from exc


def finite_all(obj, path=""):
    """Every numeric leaf must be finite; booleans and strings are ignored."""
    bad = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            bad += finite_all(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            bad += finite_all(v, f"{path}[{i}]")
    elif isinstance(obj, float) and not math.isfinite(obj):
        bad.append(path)
    return bad
# Prove the check detects bad numeric leaves while allowing legitimate null.
eq("legitimate null survives serialization", run("({value:null})")["value"], None)
for invalid in ("NaN", "Infinity", "-Infinity"):
    try:
        run("({nested:[{value:" + invalid + "}]})")
    except AssertionError:
        ok("non-finite leaf rejected: " + invalid, True)
    else:
        ok("non-finite leaf rejected: " + invalid, False)


# ---------------------------------------------------------------- 1 concrete
r = run("Concrete.compute({length:4,lengthUnit:'m',width:3,widthUnit:'m',thickness:100,thicknessUnit:'mm',wastePct:5,bagSize:'60',pricePerBag:7})")
near("concrete area ft2", r["areaFt2"], 4 * 3 * (1 / 0.3048) ** 2, 0.01)
near("concrete volume m3", r["volumeM3"], 1.2, 1e-6)
near("concrete volume ft3", r["volumeFt3"], 42.3775, 0.01)
eq("concrete 60 lb bags", r["bags"], math.ceil(42.3775 * 1.05 / 0.45))
near("concrete cost", r["totalCost"], r["bags"] * 7, 1e-9)
# inverse: the number of bags must cover the order with less than one spare bag
covered = r["bags"] * 0.45
ok("concrete bags cover the order", covered >= 42.3775 * 1.05 and covered - 42.3775 * 1.05 < 0.45)
eq("concrete zero length is an error", "error" in run("Concrete.compute({length:0,width:10,thickness:4})"), True)
eq("concrete negative waste clamps to zero", run("Concrete.compute({length:10,width:10,thickness:4,wastePct:-5})")["wastePct"], 0)

# ---------------------------------------------------------------- 2 seller
r = run("Seller.compute({platform:'tiktok',price:100,shippingCharged:0,shippingCost:0,cogs:0})")
near("tiktok $100 referral", r["platformFee"], 6.0, 1e-9)
near("tiktok $100 total fees", r["totalFees"], 6.0, 1e-9)
near("tiktok $100 payment is zero", r["paymentFee"], 0.0, 1e-9)
r = run("Seller.compute({platform:'etsy',price:1000,shippingCharged:0,shippingCost:0,cogs:0,offsitePct:15})")
near("etsy offsite cap at $1000", r["offsiteFee"], 100.0, 1e-9)
r = run("Seller.compute({platform:'etsy',price:45,shippingCharged:0,shippingCost:6,cogs:12})")
near("etsy $45 net", r["netProfit"], 45 - (45 * 0.065 + 45 * 0.03 + 0.25 + 0.20) - 18, 1e-9)
near("etsy $45 margin", r["marginPct"], (45 - (45 * 0.065 + 45 * 0.03 + 0.25 + 0.20) - 18) / 45 * 100, 1e-9)
# inverse: profit at break-even is zero, in both fee regions
for price, cogs in ((20, 15), (1000, 900)):
    be = run(f"Seller.compute({{platform:'etsy',price:1,shippingCharged:0,shippingCost:6,cogs:{cogs},offsitePct:15,adMode:'percent',adValue:10}}).breakEvenPrice")
    chk = run(f"Seller.compute({{platform:'etsy',price:{be},shippingCharged:0,shippingCost:6,cogs:{cogs},offsitePct:15,adMode:'percent',adValue:10}}).netProfit")
    near(f"seller break-even {price} is zero", chk, 0.0, 0.02)
# break-even must also recover an affiliate commission charged on item price
be_aff = run("Seller.compute({platform:'tiktok',price:10,shippingCharged:5,shippingCost:6,cogs:8,affiliatePct:10,listingFee:0.2,adMode:'fixed',adValue:2}).breakEvenPrice")
chk_aff = run(f"Seller.compute({{platform:'tiktok',price:{be_aff},shippingCharged:5,shippingCost:6,cogs:8,affiliatePct:10,listingFee:0.2,adMode:'fixed',adValue:2}}).netProfit")
near("seller break-even includes affiliate", chk_aff, 0.0, 0.01)
ok("seller break-even finite", all(math.isfinite(x) for x in [
    run("Seller.compute({platform:'etsy',price:10,shippingCharged:0,shippingCost:5,cogs:3,offsitePct:15}).breakEvenPrice")]))

# ---------------------------------------------------------------- money group (3rd pass)
# Offsite Ads has two fee regions. A break-even price must be a real
# zero-profit price in the region the fee formula actually uses there.
cap_be = run("Seller.compute({platform:'etsy',price:1000,shippingCharged:0,shippingCost:6,cogs:900,listingFee:0.2,offsitePct:15}).breakEvenPrice")
ok("seller cap-region break-even above the $667 cap threshold", cap_be > 100 / 0.15, str(cap_be))
near("seller cap-region break-even is zero profit",
     run(f"Seller.compute({{platform:'etsy',price:{cap_be},shippingCharged:0,shippingCost:6,cogs:900,listingFee:0.2,offsitePct:15}}).netProfit"), 0.0, 0.01)
# A shipping credit that already covers the costs must not produce a made-up
# break-even price from the capped line (the old fallback did exactly that).
credit = run("Seller.compute({platform:'etsy',price:45,shippingCharged:19.14,shippingCost:6.06,cogs:2.22,listingFee:0.2,offsitePct:15})")
ok("seller shipping credit reports break-even at or below zero", credit["breakEvenPrice"] <= 0, str(credit["breakEvenPrice"]))
ok("seller shipping credit is profitable at $1", run("Seller.compute({platform:'etsy',price:1,shippingCharged:19.14,shippingCost:6.06,cogs:2.22,listingFee:0.2,offsitePct:15}).netProfit") > 0)
# ROAS left at zero is an unset field: no ad spend, and the break-even must
# match the no-ads figure instead of assuming a 100 percent spend.
roas0 = run("Seller.compute({platform:'etsy',price:45,shippingCharged:0,shippingCost:6,cogs:12,adMode:'roas',adValue:0})")
near("seller ROAS 0 spends nothing", roas0["adSpend"], 0.0, 1e-12)
near("seller ROAS 0 break-even equals no-ads", roas0["breakEvenPrice"],
     run("Seller.compute({platform:'etsy',price:45,shippingCharged:0,shippingCost:6,cogs:12}).breakEvenPrice"), 1e-9)
# Etsy's 12 percent offsite rate for shops over $10,000, still capped at $100.
near("seller offsite 12% of $500", run("Seller.compute({platform:'etsy',price:500,shippingCharged:0,cogs:0,offsitePct:12}).offsiteFee"), 60.0, 1e-9)
near("seller offsite 12% still capped", run("Seller.compute({platform:'etsy',price:2000,shippingCharged:0,cogs:0,offsitePct:12}).offsiteFee"), 100.0, 1e-9)

# Flat-rate trucking: the break-even number is a price per load, not a rate.
flat_be = run("Trucking.compute({loadedMiles:400,deadheadMiles:100,rateMode:'flat',rate:900,brokerPct:10,mpg:5,fuelPrice:3.7,maintPerMile:0.2,insPerMile:0.1}).breakEvenRate")
near("trucking flat break-even", flat_be, 520 / 0.9, 1e-9)
near("trucking flat break-even is zero profit",
     run(f"Trucking.compute({{loadedMiles:400,deadheadMiles:100,rateMode:'flat',rate:{flat_be},brokerPct:10,mpg:5,fuelPrice:3.7,maintPerMile:0.2,insPerMile:0.1}}).netProfit"), 0.0, 1e-6)

# Heavy care must stop at the remaining out-of-pocket maximum, not run on.
near("cobra heavy use stops at the remaining cap",
     run("Cobra.compute({months:6,cobra:{premium:720,deductible:1000,deductibleMet:0,oopMax:5000,oopSpent:1000},aca:{premium:480,deductible:4500,oopMax:9000},typical:100000,scenario:'typical'}).cobra.outOfPocket"), 4000.0, 1e-9)

# The EV can lose: a 60 cent rate at 2 mi/kWh costs more than a 50 mpg petrol car.
ev_bad = run("Ev.compute({annualMiles:12000,evMilesPerKwh:2.0,homeRate:0.6,publicRate:0.6,homeSharePct:100,gasMpg:50,gasPrice:3.0})")
near("ev can report a negative saving", ev_bad["annualSavings"], 720 - 3600, 1e-9)
near("ev negative saving percent", ev_bad["savingsPct"], (720 - 3600) / 720 * 100, 1e-9)

# Pricing at the break-even price with a zero target margin earns nothing.
p3_be = run("Print3D.compute({spoolPrice:25,spoolWeightG:1000,modelG:120,purgeG:40,supportG:20,printHours:8,powerW:120,kwhPrice:0.16,printerPrice:600,lifeHours:4000,laborMin:10,laborRate:15,failPct:5,marginPct:0,feePct:9.5,feeFlat:0.45}).breakEvenPrice")
near("print3d break-even is zero profit",
     run(f"Print3D.compute({{spoolPrice:25,spoolWeightG:1000,modelG:120,purgeG:40,supportG:20,printHours:8,powerW:120,kwhPrice:0.16,printerPrice:600,lifeHours:4000,laborMin:10,laborRate:15,failPct:5,marginPct:0,feePct:9.5,feeFlat:0.45}}).profit"), 0.0, 0.005)

# In-app subscriptions pay the store fee first on every comparison row.
comp_iap = run("Streamer.compare({tier1:100,inApp:true,storeFeePct:30})")
near("compare in-app twitch", comp_iap["rows"][0]["creator"], 499 * 0.7 * 0.5, 1e-9)
near("compare in-app youtube", comp_iap["rows"][1]["creator"], 499 * 0.7 * 0.7, 1e-9)
near("compare in-app kick", comp_iap["rows"][2]["creator"], 499 * 0.7 * 0.95, 1e-9)

# ---------------------------------------------------------------- 3 eDPI
r = run("Sens.fromSensitivity({dpi:800,game:'valorant',sensitivity:0.35})")
near("edpi valorant", r["eDPI"], 280, 1e-9)
near("edpi cm/360", r["cm360"], 360 / (0.35 * 0.07) / 800 * 2.54, 1e-9)
near("edpi counts", r["counts360"], 360 / (0.35 * 0.07), 1e-6)
for game in ["valorant", "cs2", "apex", "ow2", "fortnite", "cod", "r6"]:
    s = run(f"Sens.toSensitivity({{dpi:800,game:'{game}',cm360:{r['cm360']}}})")
    near(f"edpi inverse {game} cm", s["cm360"], r["cm360"], 1e-9)
eq("edpi zero dpi error", "error" in run("Sens.fromSensitivity({dpi:0,game:'cs2',sensitivity:1})"), True)

# ---------------------------------------------------------------- 4 trucking
r = run("Trucking.compute({loadedMiles:500,deadheadMiles:60,rateMode:'permile',rate:2.4,brokerPct:8,factoringPct:3,mpg:6.5,fuelPrice:3.85,maintPerMile:0.18,insPerMile:0.09,fixedCost:150,hours:11})")
gross = 500 * 2.4
net = gross * (1 - 0.11)
fuel = 560 / 6.5 * 3.85
cost = fuel + 560 * 0.18 + 560 * 0.09 + 150
near("trucking gross", r["grossRevenue"], gross, 1e-9)
near("trucking net revenue", r["netRevenue"], net, 1e-9)
near("trucking total cost", r["totalCost"], cost, 1e-9)
near("trucking net profit", r["netProfit"], net - cost, 1e-9)
near("trucking cost per mile", r["costPerMile"], cost / 560, 1e-9)
be = run("Trucking.compute({loadedMiles:500,deadheadMiles:60,rateMode:'permile',rate:1,brokerPct:11,mpg:6.5,fuelPrice:3.85,maintPerMile:0.18,insPerMile:0.09,fixedCost:150}).breakEvenRate")
chk = run(f"Trucking.compute({{loadedMiles:500,deadheadMiles:60,rateMode:'permile',rate:{be},brokerPct:11,mpg:6.5,fuelPrice:3.85,maintPerMile:0.18,insPerMile:0.09,fixedCost:150}}).netProfit")
near("trucking break-even net zero", chk, 0.0, 1e-6)
eq("trucking no miles error", "error" in run("Trucking.compute({loadedMiles:0,deadheadMiles:0,rate:2})"), True)

# ---------------------------------------------------------------- 5 gravel
r = run("Gravel.computeBulk({length:20,width:10,depth:2,depthUnit:'in',material:'mulch',wastePct:5,priceMode:'yd3',price:38})")
vol = 200 * 2 / 12
near("gravel volume ft3", r["volumeFt3"], vol, 1e-9)
near("gravel yd3 with waste", r["totalYd3"], vol / 27 * 1.05, 1e-9)
near("gravel tons", r["tons"], vol / 27 * 1.05 * 0.40, 1e-9)
eq("gravel bags", r["bags"], math.ceil(vol * 1.05 / 2))
near("gravel cost", r["cost"], vol / 27 * 1.05 * 38, 1e-9)
d = run("Gravel.computeDeck({length:16,width:12,boardWidth:5.5,gapIn:0.125,wastePct:5,boardLengthFt:12,joistSpacingIn:16,pricePerBoard:18})")
rows = math.ceil(144 / 5.625)
eq("deck rows", d["rows"], rows)
eq("deck boards", d["boards"], math.ceil(rows * 16 * 1.05 / 12))
eq("deck joists", d["joistCount"], math.ceil(16 * 12 / 16) + 1)
pieces = math.ceil(16 / 12)
eq("deck butt joints", d["buttJoints"], (pieces - 1) * rows)
eq("deck screws", d["screws"], math.ceil((rows * d["joistCount"] * 2 + d["buttJoints"] * 2) * 1.05))
eq("deck screw count ignores stock boards", d["screws"], 765)
near("deck cost", d["cost"], d["boards"] * 18, 1e-9)

# ---------------------------------------------------------------- 6 cobra
r = run("Cobra.compute({months:6,coinsurancePct:20,cobra:{premium:720,deductible:3000,deductibleMet:1200,oopMax:8500,oopSpent:1500},aca:{premium:480,deductible:4500,deductibleMet:0,oopMax:9200,oopSpent:0},typical:3500,scenario:'typical'})")
cobra_care = min(1800 + 1700 * 0.2, 7000)
near("cobra care", r["cobra"]["outOfPocket"], cobra_care, 1e-9)
near("cobra total", r["cobra"]["total"], 4320 + cobra_care, 1e-9)
near("aca care", r["aca"]["outOfPocket"], 3500, 1e-9)
near("aca total", r["aca"]["total"], 2880 + 3500, 1e-9)
near("aca saves", r["savingsFromAca"], (4320 + cobra_care) - (2880 + 3500), 1e-9)
bad = run("Cobra.compute({months:6,cobra:{premium:720,deductible:3000,deductibleMet:1200,oopMax:5000,oopSpent:1000},aca:{premium:480,deductible:4500},typical:100000})")
eq("cobra cap correction flag", bad["cobra"]["oopCorrected"], True)
near("cobra corrected cap", bad["cobra"]["oopRemaining"], 3800, 1e-9)
eq("cobra months clamp", run("Cobra.compute({months:20,cobra:{premium:700},aca:{premium:400}})")["months"], 12)

# ---------------------------------------------------------------- 7 EV
r = run("Ev.compute({annualMiles:13500,evMilesPerKwh:3.5,homeRate:0.16,publicRate:0.45,homeSharePct:80,gasMpg:30,gasPrice:3.6,years:5})")
blend = 0.16 * 0.8 + 0.45 * 0.2
near("ev blended rate", r["blendedRate"], blend, 1e-12)
near("ev annual cost", r["evAnnualCost"], 13500 / 3.5 * blend, 1e-9)
near("gas annual cost", r["gasAnnualCost"], 13500 / 30 * 3.6, 1e-9)
near("ev saving", r["annualSavings"], 13500 / 30 * 3.6 - 13500 / 3.5 * blend, 1e-9)
near("ev mpge", r["evMpge"], 3.5 * 33.705, 1e-9)
eq("ev zero mpg error", "error" in run("Ev.compute({annualMiles:1000,evMilesPerKwh:3,gasMpg:0,gasPrice:3})"), True)

# ---------------------------------------------------------------- 8 stair
r = run("Stair.computeStairs({rise:96,riseUnit:'in',targetRiserIn:7.75,treadDepthIn:10.5})")
eq("stair 96 in at 7.75 -> 13 risers", r["risers"], 13)
near("stair riser sums to total", r["riserIn"] * r["risers"], 96, 1e-9)
ok("stair riser under code", r["riserIn"] <= 7.75)
eq("stair treads one fewer", r["treads"], r["risers"] - 1)
near("stair run", r["runIn"], (r["risers"] - 1) * 10.5, 1e-9)
near("stair stringer", r["stringerIn"], math.hypot(96, (r["risers"] - 1) * 10.5), 1e-9)
r2 = run("Stair.computeStairs({rise:2500,riseUnit:'mm',targetRiserIn:7.5,treadDepthIn:10.5})")
eq("stair metric 2500 mm -> 13 risers", r2["risers"], 13)
near("stair metric riser mm", r2["riserMm"], 2500 / 13, 1e-6)
near("stair metric stringer mm matches the page figure", r2["stringerMm"], 4061, 0.5)
roof = run("Stair.computeRoof({pitch:6,runFt:12,overhangFt:1})")
near("roof angle 6:12", roof["angleDeg"], math.degrees(math.atan(0.5)), 1e-9)
near("roof common multiplier", roof["commonMult"], math.hypot(12, 6) / 12, 1e-9)
near("roof rafter", roof["commonRafterFt"], 13 * math.hypot(12, 6) / 12, 1e-9)

# ---------------------------------------------------------------- 9 battery
# Target 2 hours on a flooded pack at 1000 W / 12 V / 90 %: feed the returned
# capacity back through the runtime calculation and require exactly 2 hours.
r = run("Battery.compute({loadW:1000,voltage:12,capacity:100,capacityUnit:'ah',chemistry:'flooded',inverterEff:90,peukert:true,targetHours:2})")
near("battery Peukert target capacity runs 2 h", r["targetCheckHours"], 2.0, 1e-6)
I = 1000 / (0.9 * 12)
k = 1.25
C_expected = (I * 2 * (20 * I) ** (k - 1) / 0.5) ** (1 / k)
near("battery target Ah closed form", r["ahForTarget"], C_expected, 1e-6)
r_light = run("Battery.compute({loadW:5,voltage:12,capacity:100,capacityUnit:'ah',chemistry:'agm',inverterEff:90,peukert:true,targetHours:100})")
near("battery light-load target still reaches 100 h", r_light["targetCheckHours"], 100, 1e-6)
near("battery light-load target uses the DoD formula", r_light["ahForTarget"], (5 / (0.9 * 12)) * 100 / 0.5, 1e-6)
r2 = run("Battery.compute({loadW:100,voltage:12,capacity:100,capacityUnit:'ah',chemistry:'agm',inverterEff:90,peukert:true})")
current = 100 / (0.9 * 12)
factor = min(1, (100 / 20 / current) ** 0.15)
near("battery AGM runtime", r2["runtimeHours"], 100 * 0.5 * factor / current, 1e-9)
r3 = run("Battery.compute({loadW:100,voltage:12,capacity:100,capacityUnit:'ah',chemistry:'lifepo4',inverterEff:90,peukert:true})")
near("battery LiFePO4 runtime", r3["runtimeHours"], 100 * 0.9 / current, 1e-9)
eq("battery zero load error", "error" in run("Battery.compute({loadW:0,voltage:12,capacity:100})"), True)

# ---------------------------------------------------------------- 10 streamer
r = run("Streamer.compute({platform:'twitch',bits:5000,tier1:100,tier2:0,tier3:0,taxRatePct:0})")
near("twitch bits + subs", r["creatorTotal"], 50 + 100 * 4.99 * 0.5, 1e-9)
near("twitch take of gross", r["takeOfGross"], (50 + 249.5) / 549, 1e-9)
pp = run("Streamer.compute({platform:'twitch',tier1:100,partnerPlus:true})")
near("twitch partner plus", pp["creatorTotal"], 349.3, 1e-9)
mob = run("Streamer.compute({platform:'twitch',tier1:100,inApp:true,storeFeePct:30})")
near("twitch mobile", mob["creatorTotal"], 174.65, 1e-9)
yt = run("Streamer.compute({platform:'youtube',memberships:100,memberPrice:4.99})")
near("youtube memberships", yt["creatorTotal"], 349.3, 1e-9)
kick = run("Streamer.compute({platform:'kick',tier1:100,tier2:10})")
near("kick subs", kick["creatorTotal"], (499 + 99.9) * 0.95, 1e-9)
cmp = run("Streamer.compare({tier1:100,tier2:10})")
near("compare youtube", cmp["rows"][1]["creator"], 598.9 * 0.7, 1e-9)
bits_app = run("Streamer.compute({platform:'twitch',bits:5000,inApp:true,storeFeePct:30,taxRatePct:0})")
near("twitch bits pay a cent each even in-app", bits_app["creatorTotal"], 50, 1e-9)
near("twitch bits have no store fee", bits_app["storeTotal"], 0, 1e-9)
eq("streamer nothing entered error", "error" in run("Streamer.compute({platform:'twitch'})"), True)

# ---------------------------------------------------------------- 11 3D print
r = run("Print3D.compute({spoolPrice:25,spoolWeightG:1000,modelG:120,purgeG:40,supportG:20,printHours:8,powerW:120,kwhPrice:0.16,printerPrice:600,lifeHours:4000,laborMin:10,laborRate:15,extraCost:0,failPct:5,marginPct:30,feePct:9.5,feeFlat:0.45})")
base = 180 * 0.025 + 0.96 * 0.16 + 8 * 600 / 4000
cost = base / 0.95 + 2.5
near("print base material/energy/depr", base, 5.8536, 1e-9)
near("print cost with failure", r["cost"], cost, 1e-9)
near("print price", r["price"], (cost + 0.45) / (1 - 0.395), 1e-9)
near("print fee", r["feeAmount"], r["price"] * 0.095 + 0.45, 1e-9)
eq("print 100% failure is an explicit error", "error" in run("Print3D.compute({spoolPrice:25,spoolWeightG:1000,modelG:100,failPct:100})"), True)
eq("print 0% failure has no gross-up", run("Print3D.compute({spoolPrice:25,spoolWeightG:1000,modelG:100,failPct:0})")["wasteMultiplier"], 1)
eq("print margin+fee >= 100 error", "error" in run("Print3D.compute({spoolPrice:25,spoolWeightG:1000,modelG:100,marginPct:80,feePct:25})"), True)

# ---------------------------------------------------------------- 12 EXIF
# Build a minimal little-endian TIFF with Make, Model, DateTimeOriginal, GPS pointer.
def tiff(make=b"TestCam\0", model=b"ModelX\0", gps=True):
    # header + IFD0 with 4 entries + Exif IFD + GPS IFD, all offsets computed
    entries = []
    data = b""
    base = 8
    # IFD0: 0x010F Make (ASCII), 0x0110 Model, 0x8769 Exif pointer, 0x8825 GPS pointer
    n = 4
    ifd_size = 2 + n * 12 + 4
    make_off = base + ifd_size
    model_off = make_off + len(make)
    exif_ifd_off = model_off + len(model)
    exif_ifd = b""
    gps_ifd_off = 0
    # Exif IFD with one entry DateTimeOriginal
    dto = b"2026:11:29 10:00:00\0"
    exif_size = 2 + 1 * 12 + 4
    dto_off = exif_ifd_off + exif_size
    exif_ifd = (1).to_bytes(2, "little") + (0x9003).to_bytes(2, "little") + (2).to_bytes(2, "little") + len(dto).to_bytes(4, "little") + dto_off.to_bytes(4, "little") + (0).to_bytes(4, "little")
    gps_ifd = b""
    if gps:
        gps_ifd_off = dto_off + len(dto)
        gps_ifd = (1).to_bytes(2, "little") + (0x0002).to_bytes(2, "little") + (5).to_bytes(2, "little") + (3).to_bytes(4, "little") + (0).to_bytes(4, "little") + (0).to_bytes(4, "little")
    out = b"II" + (42).to_bytes(2, "little") + (base).to_bytes(4, "little")
    out += n.to_bytes(2, "little")
    out += (0x010F).to_bytes(2, "little") + (2).to_bytes(2, "little") + len(make).to_bytes(4, "little") + make_off.to_bytes(4, "little")
    out += (0x0110).to_bytes(2, "little") + (2).to_bytes(2, "little") + len(model).to_bytes(4, "little") + model_off.to_bytes(4, "little")
    out += (0x8769).to_bytes(2, "little") + (4).to_bytes(2, "little") + (1).to_bytes(4, "little") + exif_ifd_off.to_bytes(4, "little")
    out += (0x8825).to_bytes(2, "little") + (4).to_bytes(2, "little") + (1).to_bytes(4, "little") + gps_ifd_off.to_bytes(4, "little")
    out += (0).to_bytes(4, "little")
    out += make + model + exif_ifd + dto + b"\0" + gps_ifd
    return out

tif = tiff()
jpeg = b"\xff\xd8" + b"\xff\xe1" + (len(tif) + 8).to_bytes(2, "big") + b"Exif\0\0" + tif + b"\xff\xda\x00\x02"
# quickjs has no window; pass the bytes through a temporary global
ctx.eval("var __jpeg = [" + ",".join(str(b) for b in jpeg) + "];")
r = run("Exif.summarize(__jpeg)")
eq("exif jpeg type", r["type"], "jpeg")
eq("exif jpeg has exif", r["hasExif"], True)
eq("exif jpeg gps", r["hasGps"], True)
eq("exif jpeg make", r["make"], "TestCam")
eq("exif jpeg model", r["model"], "ModelX")
eq("exif jpeg date", r.get("dateTimeOriginal") or r["dateTime"], "2026:11:29 10:00:00")
# PNG with eXIf chunk
png = b"\x89PNG\r\n\x1a\n" + (len(tif)).to_bytes(4, "big") + b"eXIf" + tif + (0).to_bytes(4, "big")
png += (0).to_bytes(4, "big") + b"IEND" + (0).to_bytes(4, "big")
ctx.eval("var __png = [" + ",".join(str(b) for b in png) + "];")
r = run("Exif.summarize(__png)")
eq("exif png type", r["type"], "png")
eq("exif png exif", r["hasExif"], True)
eq("exif png make", r["make"], "TestCam")
# WebP with EXIF chunk
webp = b"RIFF" + (len(tif) + 14).to_bytes(4, "little") + b"WEBP" + b"EXIF" + len(tif).to_bytes(4, "little") + tif + b"\0"
ctx.eval("var __webp = [" + ",".join(str(b) for b in webp) + "];")
r = run("Exif.summarize(__webp)")
eq("exif webp type", r["type"], "webp")
eq("exif webp exif", r["hasExif"], True)
eq("exif webp gps", r["hasGps"], True)
eq("exif clean name keeps format", run("Exif.cleanFileName('IMG 1.HEIC','image/webp')"), "IMG-1-clean.webp")

# ---------------------------------------------------------------- 13 generator
r = run("Generator.compute({loads:[{name:'fridge',run:150,surge:1200},{name:'router',run:15,surge:15},{name:'lights',run:100,surge:100}],mode:'sequential',marginPct:20,surgeMarginPct:5})")
near("gen run total", r["runTotal"], 265, 1e-9)
near("gen sequential surge", r["sequentialSurge"], 1315, 1e-9)
near("gen required running", r["requiredRun"], 318, 1e-9)
near("gen required surge", r["requiredSurge"], 1315 * 1.05, 1e-9)
eq("gen recommended running rounded", r["recommendedRunRounded"], 1200)
eq("gen recommended surge rounded", r["recommendedSurge"], 1500)
r2 = run("Generator.compute({loads:[{name:'well',run:750,surge:2100},{name:'fridge',run:150,surge:1200},{name:'blower',run:400,surge:800},{name:'small',run:115,surge:115}],mode:'sequential',marginPct:20,surgeMarginPct:5})")
eq("gen example 2 running", r2["recommendedRunRounded"], 2400)
eq("gen example 2 surge", r2["recommendedSurge"], 3000)
r3 = run("Generator.compute({loads:[{name:'well',run:750,surge:2100},{name:'fridge',run:150,surge:1200},{name:'blower',run:400,surge:800},{name:'small',run:115,surge:115}],mode:'simultaneous',marginPct:20,surgeMarginPct:5})")
eq("gen simultaneous running", r3["recommendedRunRounded"], 3600)
eq("gen simultaneous surge", r3["recommendedSurge"], 4500)
r4 = run("Generator.compute({loads:[{name:'fridge',run:150,surge:1200},{name:'router',run:15,surge:15},{name:'lights',run:100,surge:100},{name:'ac',run:700,surge:1500}],mode:'sequential',marginPct:20,surgeMarginPct:5})")
near("gen AC example running total", r4["runTotal"], 965, 1e-9)
near("gen AC example surge", r4["sequentialSurge"], 2015, 1e-9)
eq("gen AC example recommendation run", r4["recommendedRunRounded"], 1700)
eq("gen AC example recommendation surge", r4["recommendedSurge"], 2200)
eq("gen no loads error", "error" in run("Generator.compute({loads:[]})"), True)

# ---------------------------------------------------------------- 14 towing
lb = run("Towing.compute({units:'lb',payloadCapacity:1600,maxTowing:9200,hitchLimit:920,hitchLimitWDH:1300,passengers:400,vehicleCargo:300,trailerWeight:6000,tongueMode:'ratio',tonguePct:12})")
kg = run("Towing.compute({units:'kg',payloadCapacity:1600/2.2046226,maxTowing:9200/2.2046226,hitchLimit:920/2.2046226,hitchLimitWDH:1300/2.2046226,passengers:400/2.2046226,vehicleCargo:300/2.2046226,trailerWeight:6000/2.2046226,tongueMode:'ratio',tonguePct:12})")
for key in ["payloadUsed", "payloadRemaining", "tongueWeight", "trailerWeight", "maxTowing", "hitchLimit", "maxTrailer"]:
    near(f"towing kg {key} matches lb/{2.2046226}", kg[key], lb[key] / 2.2046226, 1e-6)
near("towing payload used", lb["payloadUsed"], 1420, 1e-9)
near("towing payload left", lb["payloadRemaining"], 180, 1e-9)
near("towing max trailer", lb["maxTrailer"], min(9200, (1600 - 700) / 0.12), 1e-9)
eq("towing passes", lb["verdict"], "pass")
eq("towingkg passes", kg["verdict"], "pass")
err = run("Towing.compute({units:'kg',payloadCapacity:0,maxTowing:1000,hitchLimit:100,trailerWeight:500})")
ok("towing zero payload error", "error" in err)

# ---------------------------------------------------------------- 15 aquarium
r = run("Aquarium.compute({tankMode:'preset',tankId:'20l',filterGph:100,species:[{id:'neon',qty:6}]})")
near("aq volume gal", r["gallons"], 30 * 12 * 12 / 231, 1e-9)
near("aq surface in2", r["surfaceIn2"], 360, 1e-9)
near("aq filter credit", r["filterFactor"], 1.25, 1e-9)
near("aq capacity", r["capacityInches"], 37.5, 1e-9)
near("aq stocking pct", r["stockingPct"], 9 / 37.5 * 100, 1e-9)
near("aq water change", r["waterChangePct"], 16, 1e-9)
r2 = run("Aquarium.compute({tankMode:'volume',gallons:20,filterGph:100,species:[]})")
near("aq volume-mode depth is the cube side", r2["waterDepthIn"], (20 * 231) ** (1 / 3), 1e-9)
eq("aq zero volume error", "error" in run("Aquarium.compute({tankMode:'volume',gallons:0})"), True)

# ---------------------------------------------------------------- 16 pool
r = run("Pool.compute({volumeMode:'gallons',gallons:15000,fc:{current:1,target:10},chlorine:'liquid10',ph:{current:7.4,target:7.4},ta:{current:100,target:100}})")
near("pool 10% liquid dose gal", r["fc"]["selected"]["gallons"], 9 * 15000 / 100000, 1e-9)
near("pool 10% liquid dose fl oz", r["fc"]["selected"]["flOz"], 9 * 15000 / 100000 * 128, 1e-9)
near("pool calhypo lb", r["fc"]["calHypo"]["lb"], 9 * 15000 * 3.785411784 / (0.65 * 453592.37), 1e-9)
r2 = run("Pool.compute({volumeMode:'shape',dims:{shape:'round',unit:'ft',diameter:18,depth:4},fc:{current:2,target:4},chlorine:'liquid10',ph:{current:7.4,target:7.4},ta:{current:100,target:100}})")
near("pool round gallons", r2["volumeGal"], math.pi * 81 * 4 * 7.480519, 1e-6)
near("pool 2 ppm 10% fl oz", r2["fc"]["selected"]["flOz"], 2 * r2["volumeGal"] / 100000 * 128, 1e-9)
near("pool 2 ppm 10% is 19.5 oz", r2["fc"]["selected"]["flOz"], 19.49, 0.05)
r3 = run("Pool.compute({volumeMode:'gallons',gallons:20000,fc:{current:1,target:1},ph:{current:7.8,target:7.0},ta:{current:110,target:110}})")
eq("pool pH downward direction", r3["ph"]["direction"], "down")
eq("pool pH demand test required", r3["ph"]["needsDemandTest"], True)
eq("pool pH unverified dose withheld", r3["ph"]["down"], None)
r4 = run("Pool.compute({volumeMode:'gallons',gallons:20000,fc:{current:1,target:1},ph:{current:7.8,target:7.4},ta:{current:110,target:110}})")
eq("pool small correction still needs measured demand", r4["ph"]["needsDemandTest"], True)
eq("pool acid quantity is not returned", r4["ph"]["down"], None)
r5 = run("Pool.compute({gallons:10000,ph:{current:7.2,target:7.6},ta:{current:140,target:100}})")
eq("pool base demand direction", r5["ph"]["direction"], "up")
eq("pool base dose withheld", r5["ph"]["up"], None)
eq("pool acid TA dose withheld", "muriaticOz" in r5["ta"]["dose"], False)
eq("pool tiny volume error", "error" in run("Pool.compute({volumeMode:'gallons',gallons:10})"), True)

# ---------------------------------------------------------------- 17 DC wire
r = run("DcWire.compute({voltage:12,loadMode:'amps',current:150,length:3,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
near("dc 150 A required ampacity", r["ampacityRequired"], 187.5, 1e-9)
eq("dc 150 A is 3/0", r["awg"], "3/0")
near("dc drop at 3/0", r["dropV"], 150 * 12.9 * 6 / 167800, 1e-9)
eq("dc fuse fits", r["fuseOk"], True)
eq("dc fuse 200 A", r["fuse"], 200)
r2 = run("DcWire.compute({voltage:12,loadMode:'amps',current:10,length:15,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
near("dc 10 A cm required", r2["cmRequired"], 12.9 * 10 * 30 / 0.36, 1e-9)
eq("dc 10 A 15 ft is 8 AWG", r2["awg"], "8")
near("dc 10 A drop", r2["dropV"], 10 * 12.9 * 30 / 16510, 1e-9)
r3 = run("DcWire.compute({voltage:24,loadMode:'watts',watts:600,powerFactor:1,length:30,lengthUnit:'ft',conductor:'cu',maxDropPct:2})")
near("dc watts amps", r3["amps"], 25, 1e-9)
eq("dc 24 V 600 W 30 ft 2% is 4 AWG", r3["awg"], "4")
r4 = run("DcWire.compute({voltage:12,loadMode:'amps',current:200,length:40,lengthUnit:'ft',conductor:'cu',maxDropPct:1})")
eq("dc beyond table both limits", r4["limitedBy"], "both")
eq("dc beyond table inadequate", r4["adequate"], False)
eq("dc zero current error", "error" in run("DcWire.compute({voltage:12,current:0,length:10})"), True)
r5 = run("DcWire.compute({voltage:12,current:65,length:1,conductor:'cu',maxDropPct:3})")
eq("dc next standard fuse is 90 A", r5["fuse"], 90)
eq("dc 85 A cable is upsized to 100 A", r5["ampacity"], 100)
eq("dc complete combination passes", r5["adequate"], True)
r6 = run("DcWire.compute({voltage:12,current:182,length:1,conductor:'cu',maxDropPct:3})")
eq("dc conductor alone passes", r6["wireAdequate"], True)
eq("dc 250 A fuse does not fit 230 A conductor", r6["adequate"], False)
r7 = run("DcWire.compute({voltage:12,current:800,length:1,conductor:'cu',maxDropPct:3})")
eq("dc no listed fuse", r7["fuse"], None)
eq("dc no recommendation above fuse table", r7["adequate"], False)

# ---------------------------------------------------------------- 18 tile
r = run("Tile.compute({mode:'dims',length:10,width:12,dimUnit:'ft',layout:'straight',tileW:12,tileH:12,tileUnit:'in',joint:3,jointUnit:'mm',thickness:9.5,thickUnit:'mm',notch:'q38',surplusPct:10,tilesPerBox:15})")
near("tile area", r["areaSqFt"], 120, 1e-9)
eq("tile tiles with waste", r["tiles"], 132)
eq("tile boxes", r["boxes"], 9)
grout_lb_sqft = (144 / 144) * (12 + 12) * (3 / 25.4) * (9.5 / 25.4) / 1728 * 100
near("tile grout per sqft", r["groutLbPerSqFt"], grout_lb_sqft, 1e-9)
near("tile grout total", r["groutLb"], 120 * grout_lb_sqft * 1.1, 1e-9)
near("tile thinset", r["thinsetLb"], 120 * 1.0 * 1.1, 1e-9)
r2 = run("Tile.compute({mode:'area',area:600,areaUnit:'sqft',layout:'straight',tileW:24,tileH:24,tileUnit:'in',joint:2,jointUnit:'mm',thickness:10,thickUnit:'mm',notch:'q12',surplusPct:10,tilesPerBox:15})")
near("tile large grout per sqft", r2["groutLbPerSqFt"], (144 / 576) * 48 * (2 / 25.4) * (10 / 25.4) / 1728 * 100, 1e-9)
near("tile large grout total", r2["groutLb"], 600 * (144 / 576) * 48 * (2 / 25.4) * (10 / 25.4) / 1728 * 100 * 1.1, 1e-9)
r8 = run("Tile.compute({mode:'area',area:100,areaUnit:'sqft',layout:'straight',tileW:12,tileH:12,tileUnit:'in',joint:0.125,jointUnit:'in',thickness:0.375,thickUnit:'in',notch:'q38',surplusPct:0})")
r4j = run("Tile.compute({mode:'area',area:100,areaUnit:'sqft',layout:'straight',tileW:12,tileH:12,tileUnit:'in',joint:0.25,jointUnit:'in',thickness:0.375,thickUnit:'in',notch:'q38',surplusPct:0})")
near("tile 12x12 1/8 in grout per sqft", r8["groutLbPerSqFt"], 24 * 0.125 * 0.375 / 1728 * 100, 1e-12)
near("tile grout at 1/4 in is twice the 1/8 in figure", r4j["groutLbPerSqFt"], 2 * r8["groutLbPerSqFt"], 1e-12)
eq("tile zero area error", "error" in run("Tile.compute({mode:'area',area:0})"), True)

# ---------------------------------------------------------------- 19 epoxy
r = run("Epoxy.compute({shape:'rect',dimUnit:'in',length:24,width:12,depth:0.125,depthUnit:'in',wastePct:10,ratioA:1,ratioB:1,basis:'volume',kitVolume:1,kitUnit:'gal',kitPrice:60})")
near("epoxy total fl oz", r["totalFlOz"], 24 * 12 * 0.125 * 16.387064 / 29.5735295625 * 1.1, 1e-9)
near("epoxy kit count", r["kits"], math.ceil(r["totalMl"] / 3785.411784), 1e-9)
r2 = run("Epoxy.compute({shape:'rect',dimUnit:'in',length:10,width:10,depth:0.25,depthUnit:'in',wastePct:0,ratioA:100,ratioB:45,basis:'weight',densityA:1.10,densityB:0.98})")
near("epoxy weight-basis density is harmonic", r2["blendedDensity"], (100 + 45) / (100 / 1.10 + 45 / 0.98), 1e-12)
near("epoxy weight total", r2["totalGrams"], r2["totalMl"] * r2["blendedDensity"], 1e-9)
near("epoxy part A weight share", r2["partA"]["grams"], r2["totalGrams"] * 100 / 145, 1e-9)
near("epoxy part A volume", r2["partA"]["ml"], r2["partA"]["grams"] / 1.10, 1e-9)
eq("epoxy zero ratio error", "error" in run("Epoxy.compute({length:10,width:10,depth:0.1,ratioA:0,ratioB:1})"), True)

# ---------------------------------------------------------------- 20 sprayer
r = run("Sprayer.compute({tankSize:25,tankUnit:'gal',mode:'perAcre',rate:32,gpa:20,area:0.36,areaUnit:'ac'})")
near("spray oz per gal", r["ozPerGal"], 1.6, 1e-9)
near("spray per tank", r["concentrateOz"], 40, 1e-9)
near("spray water", r["waterGal"], 25 - 40 / 128, 1e-9)
near("spray coverage", r["coverageSqFt"], 25 / 20 * 43560, 1e-9)
near("spray gallons for area", r["gallonsNeeded"], 0.36 * 43560 / (25 / 20 * 43560) * 25, 1e-9)
r2 = run("Sprayer.compute({tankSize:2,tankUnit:'gal',mode:'ratio',ratioX:32})")
near("spray 1:32 oz per gal", r2["ozPerGal"], 128 / 33, 1e-9)
near("spray 1:32 per 2 gal", r2["concentrateOz"], 2 * 128 / 33, 1e-9)
r3 = run("Sprayer.compute({tankSize:4,tankUnit:'L',mode:'mlPerL',rate:2})")
near("spray 2 ml/L per L", r3["concentrateMl"], 4 * 2, 1e-9)
r4 = run("Sprayer.compute({tankSize:10,tankUnit:'L',mode:'per1000',rate:1,galPer1000:1.5,area:0.25,areaUnit:'ac'})")
near("spray litre tank water in litres", r4["waterL"], r4["tankL"] - r4["concentrateOz"] / 128 * 3.785411784, 1e-9)
ok("spray litre tank note reads in litres", any(" L of mix" in n for n in r4["notes"]), str(r4["notes"][1:2]))
eq("spray impossible concentration error", "error" in run("Sprayer.compute({tankSize:1,tankUnit:'gal',mode:'perGallon',rate:100})"), True)

# ---------------------------------------------------------------- 21 chord
r = run("Chord.fromPreset('C')")
eq("chord C note names", [int(x) for x in r["frets"]], [-1, 3, 2, 0, 1, 0])
eq("chord C midi note 1", run("Chord.noteAtFret('standard',1,3)")["name"], "C")
eq("chord C midi note 2", run("Chord.noteAtFret('standard',2,2)")["name"], "E")
eq("chord C midi note 3", run("Chord.noteAtFret('standard',3,0)")["name"], "G")
eq("chord open low E", run("Chord.noteAtFret('standard',0,0)")["name"], "E")
eq("chord drop D low string", run("Chord.noteAtFret('dropd',0,0)")["name"], "D")
eq("chord DADGAD 6th", run("Chord.noteAtFret('dadgad',5,0)")["name"], "D")
svg = run("Chord.buildSvg(Chord.fromPreset('C'),{showNotes:true})")
ok("chord svg has svg tag", svg.startswith("<svg"))
ok("chord svg has six strings", svg.count('<line') >= 6)
ok("chord svg has no NaN", "NaN" not in svg and "undefined" not in svg)
f = run("Chord.fromPreset('F')")
lay = run("Chord.layout(Chord.fromPreset('F'))")
ok("chord F has a barre", any(b["fret"] == 1 for b in lay["bars"]))
eq("chord preset unknown returns null", run("Chord.fromPreset('nope')"), None)

# ---------------------------------------------------------------- 22 seating
r = run("Seating.parseRoster('Alice, Family, Chicken\\nBob, Family, Beef\\n\"Smith, Jane\", Work, Fish')")
eq("seating guests", len(r["guests"]), 3)
eq("seating quoted comma", r["guests"][2]["name"], "Smith, Jane")
plan = run("(function(){var s=Seating.samplePlan();var r=Seating.autoArrange(s.guests,s.tables,{});return {placed:Object.keys(r.placed).length,unseated:r.unseated.length,warnings:r.warnings.length};})()")
eq("seating sample all placed", plan["placed"], 20)
eq("seating sample none unseated", plan["unseated"], 0)
roundtrip = run("""(function(){
  var s=Seating.samplePlan(); var r=Seating.autoArrange(s.guests,s.tables,{});
  s.guests.forEach(function(g){var p=r.placed[g.id]; if(p){g.tableId=p.tableId;g.seat=p.seat;}});
  var json=Seating.serialize(s.guests,s.tables,{keepTogether:[['Alice Nguyen','Ben Nguyen']]});
  var back=Seating.deserialize(json);
  return {guests:back.guests.length,tables:back.tables.length,placed:back.guests.filter(function(g){return !!g.tableId;}).length,rule:back.rules.keepTogether.length};
})()""")
eq("seating roundtrip guests", roundtrip["guests"], 20)
eq("seating roundtrip placed", roundtrip["placed"], 20)
eq("seating roundtrip rule", roundtrip["rule"], 1)
bad = run("Seating.deserialize(JSON.stringify({version:1,tables:[{name:'T',seats:4}],guests:[{name:'A',table:0,seat:99},{name:'B',table:0,seat:0},{name:'C',table:0,seat:0}]}))")
eq("seating invalid seat dropped", bad["guests"][0]["tableId"], "")
eq("seating duplicate seat not double-booked", sum(1 for g in bad["guests"] if g["tableId"]) , 1)

# ---------------------------------------------------------------- 23 grid
r = run("Grid.compute({paper:'a4',cell:'mm5',margin:10})")
eq("grid A4 5 mm cols", r["cols"], 38)
eq("grid A4 5 mm rows", r["rows"], 55)
near("grid A4 content W", r["contentW"], 190, 1e-9)
near("grid A4 slack Y", r["slackY"], 2, 1e-9)
eq("grid A4 5 mm margin cols (200 wide)", run("Grid.compute({paper:'a4',cell:'mm5',margin:5})")["cols"], 40)
eq("grid letter quarter inch cols", run("Grid.compute({paper:'letter',cell:'in4',margin:10})")["cols"], 30)
eq("grid letter quarter inch rows", run("Grid.compute({paper:'letter',cell:'in4',margin:10})")["rows"], 40)
eq("grid aida14 cols", run("Grid.compute({paper:'a4',cell:'aida14',margin:5})")["cols"], 110)
eq("grid too many cells errors", "error" in run("Grid.compute({paper:'a3',cell:'custom',customValue:0.1,customUnit:'mm',margin:0})"), True)
eq("grid zero cell errors", "error" in run("Grid.compute({paper:'a4',cell:'custom',customValue:0,margin:10})"), True)
eq("grid huge margin errors", "error" in run("Grid.compute({paper:'a5',cell:'mm5',margin:100})"), True)

# ---------------------------------------------------------------- 24 Morse / Braille
r = run("Signal.encode('SOS',{wpm:20,freq:700})")
eq("morse marks", len(r["marks"]), 3)
near("morse letter 1 end", r["marks"][0]["end"], 300, 1e-9)
near("morse letter 2 start", r["marks"][1]["start"], 480, 1e-9)
near("morse total 27 units", r["durationMs"], 27 * 60, 1e-9)
near("morse letter gap", run("Signal.timing(20)")["letterGap"], 180, 1e-9)
near("morse word gap", run("Signal.timing(20)")["wordGap"], 420, 1e-9)
w = run("Signal.encode('E E',{wpm:20,freq:700})")
near("morse word gap in audio", w["marks"][1]["start"], 60 + 420, 1e-9)
eq("morse text roundtrip", run("Signal.morseToText(Signal.textToMorse('Hello World'))"), "HELLO WORLD")
eq("morse punctuation", run("Signal.MORSE['?']"), "..--..")
eq("morse letter J", run("Signal.MORSE['J']"), ".---.")
eq("morse equals sign", run("Signal.MORSE['=']"), "-...-")
eq("morse decodes J", run("Signal.morseToText('.---.')"), "J")
eq("morse decodes equals", run("Signal.morseToText('-...-')"), "=")
eq("morse J callsign", run("Signal.morseToText(Signal.textToMorse('JULIETT'))"), "JULIETT")
eq("morse every symbol round-trips", run("""(function(){var bad=[];Object.keys(Signal.MORSE).forEach(function(ch){
  if(Signal.morseToText(Signal.textToMorse(ch))!==ch) bad.push(ch);});return bad.join('')||'all';})()"""), "all")
# ITU-R M.1677-1: the codes for A-Z, 0-9 and the standard punctuation, written out
# here from the published table rather than read from the module.
ITU = {'A':'.-','B':'-...','C':'-.-.','D':'-..','E':'.','F':'..-.','G':'--.','H':'....','I':'..',
       'J':'.---.','K':'-.-','L':'.-..','M':'--','N':'-.','O':'---','P':'.--.','Q':'--.-','R':'.-.',
       'S':'...','T':'-','U':'..-','V':'...-','W':'.--','X':'-..-','Y':'-.--','Z':'--..',
       '0':'-----','1':'.----','2':'..---','3':'...--','4':'....-','5':'.....','6':'-....','7':'--...',
       '8':'---..','9':'----.','.':'.-.-.-',',':'--..--','?':'..--..','/':'-..-.',':':'---...',
       "'":'.----.','-':'-....-','(':'-.--.',')':'-.--.-','"':'.-..-.','=':'-...-','+':'.-.-.','@':'.--.-.'}
wrong = [f"{k}: module {run('Signal.MORSE[%r]' % k)!r} != {v!r}" for k, v in ITU.items()
        if run("Signal.MORSE[%r]" % k) != v]
eq("morse matches the ITU table", "; ".join(wrong) or "all", "all")
eq("braille A", run("Signal.textToBraille('a',{capitalIndicator:false})"), chr(0x2801))
eq("braille capital sign", run("Signal.textToBraille('A',{capitalIndicator:true})"), chr(0x2820) + chr(0x2801))
eq("braille number sign", run("Signal.textToBraille('1',{capitalIndicator:false})"), chr(0x283c) + chr(0x2801))
eq("braille roundtrip keeps capitals", run("Signal.brailleToText(Signal.textToBraille('Hello 123'))"), "Hello 123")
eq("braille punctuation roundtrip", run("Signal.brailleToText(Signal.textToBraille('a.b?'))"), "a.b?")
# UEB general symbols: a currency sign and the parentheses are two cells each.
# Expected cells are written from the dot numbers in ICEB rule 3.10 / 3.9.
def bcell(*groups):
    mask = lambda dots: sum(1 << (int(d) - 1) for d in dots)
    return ''.join(chr(0x2800 + mask(g)) for g in groups)

eq("braille dollar sign", run("Signal.textToBraille('$')"), bcell('4', '234'))
eq("braille open paren", run("Signal.textToBraille('(')"), bcell('5', '126'))
eq("braille close paren", run("Signal.textToBraille(')')"), bcell('5', '345'))
eq("braille decode dollar", run("Signal.brailleToText(%r)" % bcell('4', '234')), "$")
eq("braille decode parens", run("Signal.brailleToText(%r)" % bcell('5', '126', '5', '345')), "()")
eq("braille every symbol round-trips", run("""(function(){var bad=[];Object.keys(Signal.BRAILLE_DOTS).forEach(function(ch){
  var back=Signal.brailleToText(Signal.textToBraille(ch,{capitalIndicator:false}));
  if(back.toUpperCase()!==ch.toUpperCase()) bad.push(ch+':'+back);});return bad.join(' ')||'all';})()"""), "all")
eq("nato X-ray", run("Signal.textToNato('x')"), "X-ray")
eq("nato word break", run("Signal.textToNato('a b')"), "Alpha / Bravo")
wav = run("(function(){var p=Signal.encode('SOS',{wpm:20,freq:700});var w=Signal.buildWav(p,{sampleRate:22050});return {len:w.bytes.length,samples:w.samples,rate:w.sampleRate,head:Array.from(w.bytes.slice(0,4)).map(function(c){return String.fromCharCode(c);}).join('')};})()")
eq("wav length", wav["len"], 44 + wav["samples"] * 2)
eq("wav riff", wav["head"], "RIFF")
eq("wav rate", wav["rate"], 22050)

# ------------------------------------------------- 2nd-round prose/engine checks
# The prose on these pages quotes the calculator's own figures; these cases hold
# the two together so a later engine change cannot silently contradict the text.
# Fridge 150/1,200 W plus an 8,000 BTU window AC 700/1,500 W, default margins.
r = run("Generator.compute({loads:[{name:'fridge',run:150,surge:1200},{name:'ac',run:700,surge:1500}],mode:'sequential',marginPct:20,surgeMarginPct:5})")
near("gen fridge+AC running total", r["runTotal"], 850, 1e-9)
near("gen fridge+AC sequential start", r["sequentialSurge"], 850 + 1050, 1e-9)
eq("gen fridge+AC sequential recommendation", r["recommendedRunRounded"], 1600)
eq("gen fridge+AC sequential peak", r["recommendedSurge"], 2000)
r = run("Generator.compute({loads:[{name:'fridge',run:150,surge:1200},{name:'ac',run:700,surge:1500}],mode:'simultaneous',marginPct:20,surgeMarginPct:5})")
eq("gen fridge+AC simultaneous start", r["simultaneousSurge"], 2700)
eq("gen fridge+AC simultaneous recommendation", r["recommendedRunRounded"], 2300)
eq("gen fridge+AC simultaneous peak", r["recommendedSurge"], 2900)
# Above 12 kW there is no cord-and-plug inlet, so the page must not claim one fits.
big = run("Generator.outletFor(14100)")
eq("gen outlet above 12 kW key", big["key"], "over")
eq("gen outlet above 12 kW continuous rating", big["usable"], 0)
near("gen 7,200 W fits the 50 A inlet continuously", run("Generator.outletFor(7200)")["usable"], 12000 * 0.8, 1e-9)
# 55 gallon: 48 x 13 x 21 in holds 56.7 gal, which is four turnovers at 300 GPH and
# only reaches six turnovers (340 GPH) once the stock passes 85 percent.
gal55 = 48 * 13 * 21 / 231
aq55 = run("Aquarium.compute({tankMode:'preset',tankId:'55',filterGph:300,species:[{id:'angel',qty:2},{id:'rummynose',qty:12}]})")
near("aq 55 gal volume", aq55["gallons"], gal55, 1e-9)
eq("aq 55 gal at 75% wants four turnovers", aq55["baseTurnover"], 4)
near("aq 55 gal at 75% required GPH", aq55["requiredGph"], gal55 * 4, 1e-9)
aq55b = run("Aquarium.compute({tankMode:'preset',tankId:'55',filterGph:300,species:[{id:'angel',qty:2},{id:'rummynose',qty:12},{id:'neon',qty:6}]})")
ok("aq 55 gal with neons is past 85 percent", aq55b["stockingPct"] > 85, str(aq55b["stockingPct"]))
eq("aq 55 gal past 85% wants six turnovers", aq55b["baseTurnover"], 6)
near("aq 55 gal past 85% required GPH", aq55b["requiredGph"], gal55 * 6, 1e-9)
# Stabilised pool: the default target is CYA / 10, not 7.5 percent of CYA.
pool = run("Pool.compute({volumeMode:'gallons',gallons:10000,fc:{current:1,cya:50},chlorine:'liquid10',ph:{current:7.4,target:7.4},ta:{current:100,target:100}})")
near("pool default FC target is CYA/10", pool["fc"]["target"], 50 / 10, 1e-9)
near("pool CYA 50 dose is 4 ppm", pool["fc"]["delta"], 4, 1e-9)
# 12 V 20 A over 10 ft at 3 percent is 8 AWG dropping 0.3125 V (the JSON-LD figure).
dc = run("DcWire.compute({voltage:12,loadMode:'amps',current:20,length:10,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
eq("dc 12 V 20 A 10 ft is 8 AWG", dc["awg"], "8")
near("dc 12 V 20 A 10 ft drop", dc["dropV"], 20 * 12.9 * 20 / 16510, 1e-9)
# A 5 A load 25 ft away: 10 AWG over 50 ft of conductor loses 0.31 V.
dc2 = run("DcWire.compute({voltage:12,loadMode:'amps',current:5,length:25,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
eq("dc 5 A 25 ft is 10 AWG", dc2["awg"], "10")
near("dc 5 A 25 ft drop", dc2["dropV"], 5 * 12.9 * 50 / 10380, 1e-9)
near("dc 5 A 25 ft drop percent", dc2["dropPct"], 5 * 12.9 * 50 / 10380 / 12 * 100, 1e-9)
# A 400 W array at 12 V nominal: 1 percent instead of 3 percent saves 8 W, 40 Wh/day.
near("dc 400 W array 1% area", run("DcWire.compute({voltage:12,loadMode:'watts',watts:400,powerFactor:1,length:8,lengthUnit:'ft',conductor:'cu',maxDropPct:1})")["cmRequired"], 12.9 * (400 / 12) * 16 / 0.12, 1e-6)
near("dc 400 W array 3% area", run("DcWire.compute({voltage:12,loadMode:'watts',watts:400,powerFactor:1,length:8,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")["cmRequired"], 12.9 * (400 / 12) * 16 / 0.36, 1e-6)
# The prose says 12 V 10 A over 30 ft wants 6 AWG, not 8, and that doubling the
# voltage quarters the circular mils (current halves and the allowed drop doubles).
dc3 = run("DcWire.compute({voltage:12,loadMode:'amps',current:10,length:30,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
eq("dc 12 V 10 A 30 ft is 6 AWG", dc3["awg"], "6")
near("dc 12 V 10 A 30 ft area", dc3["cmRequired"], 12.9 * 10 * 60 / 0.36, 1e-6)
dc4 = run("DcWire.compute({voltage:12,loadMode:'watts',watts:480,powerFactor:1,length:10,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
dc5 = run("DcWire.compute({voltage:24,loadMode:'watts',watts:480,powerFactor:1,length:10,lengthUnit:'ft',conductor:'cu',maxDropPct:3})")
eq("dc 12 V 480 W 10 ft is 4 AWG", dc4["awg"], "4")
eq("dc 24 V 480 W 10 ft is 10 AWG", dc5["awg"], "10")
near("dc doubling the voltage quarters the area", dc5["cmRequired"], dc4["cmRequired"] / 4, 1e-6)
# Aquarium: one 6 inch angelfish consumes about eight neon tetras of the
# slim-fish allowance, and 15 harlequin rasboras fill a 30 inch capacity.
aqAngel = run("Aquarium.compute({tankMode:'volume',gallons:55,filterGph:300,species:[{id:'angel',qty:1}]})")["demand"]
near("aq one angelfish equals about eight neon tetras", aqAngel, 8 * 1.5, 0.3)
aqHarl = run("Aquarium.compute({tankMode:'volume',gallons:20,filterGph:100,species:[{id:'harlequin',qty:15}]})")
near("aq 15 harlequin rasboras are 30 inches", aqHarl["inches"], 30, 1e-9)

# ------------------------------------------------------- Procion MX immersion
# The recipe is percentage-on-weight-of-fibre arithmetic, so every expectation
# below is worked out here from the weights and percentages, not from the
# module's own intermediate values. 370 g at 5% with a 4% stock is the worked
# example printed in the CMU 62-150 full-immersion handout.
WOF, DOS, STOCK, LIQUOR = 370.0, 0.05, 0.04, 20
p = run("Procion.compute({weight:%r,dos:%r,form:'stock',stockPct:4,liquor:%r,deep:false})" % (WOF, DOS * 100, LIQUOR))
near("pmx 370 g dye", p["dyeG"], WOF * DOS, 1e-9)
near("pmx 370 g stock ml", p["stockMl"], WOF * DOS / STOCK, 1e-9)
near("pmx 370 g water ml", p["waterMl"], WOF * LIQUOR, 1e-9)
near("pmx 370 g salt", p["saltG"], WOF * 0.5, 1e-9)
near("pmx 370 g soda ash", p["sodaG"], WOF * 0.09, 1e-9)
near("pmx 370 g plain water is the bath less the stock", p["plainWaterMl"], WOF * LIQUOR - WOF * DOS / STOCK, 1e-9)
near("pmx 370 g stock in litres", p["waterL"], WOF * LIQUOR / 1000, 1e-9)
eq("pmx 370 g stock percentage", p["stockPct"], 4)
# The handout's own numbers: 18.5 g of dye, 462.5 ml of 4% stock, 7.4 L water,
# 185 g of salt and 33.3 g of soda ash.
eq("pmx handout dye", round(p["dyeG"], 4), 18.5)
eq("pmx handout stock", round(p["stockMl"], 4), 462.5)
eq("pmx handout salt", round(p["saltG"], 4), 185.0)
eq("pmx handout soda", round(p["sodaG"], 4), 33.3)

# A pound of cotton at 8% black: the salt doubles and the bath is 25:1, the way
# Jacquard's sheet is written (3 gallons per pound).
LB = 453.59237
b = run("Procion.compute({weight:1,weightUnit:'lb',dos:8,form:'stock',stockPct:4,liquor:25})")
near("pmx 1 lb in grams", b["weightG"], LB, 1e-9)
near("pmx black 8% dye", b["dyeG"], LB * 0.08, 1e-9)
near("pmx black 8% stock", b["stockMl"], LB * 0.08 / STOCK, 1e-9)
near("pmx black 8% salt doubles", b["saltG"], LB * 1.0, 1e-9)
near("pmx black 8% soda", b["sodaG"], LB * 0.09, 1e-9)
near("pmx black 8% 25:1 water", b["waterL"], LB * 25 / 1000, 1e-9)
near("pmx double salt is exactly twice the standard", b["saltG"] / run("Procion.compute({weight:1,weightUnit:'lb',dos:2})")["saltG"], 2.0, 1e-12)

# A three-colour recipe in parts: 0.5 + 2 + 1.5 = 4 parts, so 12.5 / 50 / 37.5%.
c = run("""Procion.compute({weight:370,dos:5,form:'stock',stockPct:4,colors:[
  {name:'Sun Yellow',parts:0.5},{name:'Mixing Blue',parts:2},{name:'Mixing Red',parts:1.5}]})""")
parts = [0.5, 2, 1.5]
total = sum(parts)
for i, share in enumerate(parts):
    near(f"pmx colour {i + 1} share", c["colors"][i]["sharePct"], share / total * 100, 1e-9)
    near(f"pmx colour {i + 1} grams", c["colors"][i]["grams"], WOF * DOS * share / total, 1e-9)
    near(f"pmx colour {i + 1} stock ml", c["colors"][i]["ml"], WOF * DOS * share / total / STOCK, 1e-9)
near("pmx colours sum to the batch dye", sum(x["grams"] for x in c["colors"]), c["dyeG"], 1e-9)
eq("pmx parts above 100 percent still split by share", round(sum(x["sharePct"] for x in c["colors"]), 9), 100)

# Units and the liquor ratio must not change the dye, only the volume.
g100 = run("Procion.compute({weight:100,dos:3.5})")
oz100 = run("Procion.compute({weight:100/28.349523125,weightUnit:'oz',dos:3.5})")
near("pmx ounces match grams", oz100["dyeG"], g100["dyeG"], 1e-9)
near("pmx ounces match salt", oz100["saltG"], g100["saltG"], 1e-9)
w10 = run("Procion.compute({weight:100,dos:2,liquor:10})")
w40 = run("Procion.compute({weight:100,dos:2,liquor:40})")
near("pmx 10:1 water", w10["waterMl"], 1000, 1e-9)
near("pmx 40:1 water", w40["waterMl"], 4000, 1e-9)
near("pmx liquor leaves the dye alone", w40["dyeG"], w10["dyeG"], 1e-12)
near("pmx stock strength: 8% halve the millilitres", run("Procion.compute({weight:100,dos:4,form:'stock',stockPct:8})")["stockMl"], 50, 1e-9)

# Empty and impossible inputs must return an error with no numbers attached,
# which is what stops the page showing the previous batch's recipe.
for expr in ("Procion.compute({weight:0,dos:2})", "Procion.compute({weight:100,dos:0})",
             "Procion.compute({weight:'',dos:2})", "Procion.compute({weight:100,dos:'',form:'stock'})",
             "Procion.compute({weight:100,dos:2,form:'stock',stockPct:15})"):
    out = run(expr)
    ok(f"pmx error without numbers: {expr}", "error" in out and "dyeG" not in out, str(out)[:80])

# ---------------------------------------------------------------- boundary sweep
# No compute may return NaN or Infinity for ordinary zero / negative / huge
# inputs; it must either give a finite number or a readable error.
BOUNDS = [
    "Concrete.compute({length:-1,width:0,thickness:0,wastePct:-10})",
    "Seller.compute({platform:'tiktok',price:-5,shippingCharged:-1,shippingCost:-1,cogs:-1,adMode:'roas',adValue:0})",
    "Sens.fromSensitivity({dpi:0,game:'cs2',sensitivity:0})",
    "Trucking.compute({loadedMiles:0,deadheadMiles:0,rate:0,mpg:0})",
    "Gravel.computeBulk({length:0,width:0,depth:0})",
    "Gravel.computeDeck({length:0,width:0})",
    "Cobra.compute({months:0,cobra:{premium:0},aca:{premium:0}})",
    "Ev.compute({annualMiles:0,evMilesPerKwh:0,gasMpg:0,gasPrice:0})",
    "Stair.computeStairs({rise:0,targetRiserIn:0,treadDepthIn:0})",
    "Stair.computeRoof({pitch:0,runFt:0})",
    "Battery.compute({loadW:0,voltage:0,capacity:0,targetHours:2})",
    "Streamer.compute({platform:'twitch',bits:0,tier1:0})",
    "Print3D.compute({spoolPrice:0,spoolWeightG:0,modelG:0})",
    "Generator.compute({loads:[{run:0}]})",
    "Towing.compute({units:'lb',payloadCapacity:0,maxTowing:0,hitchLimit:0,trailerWeight:0})",
    "Aquarium.compute({tankMode:'volume',gallons:0})",
    "Pool.compute({volumeMode:'gallons',gallons:0})",
    "DcWire.compute({voltage:0,current:0,length:0})",
    "Epoxy.compute({shape:'rect',length:0,width:0,depth:0,ratioA:0,ratioB:0})",
    "Tile.compute({mode:'area',area:0})",
    "Sprayer.compute({tankSize:0,mode:'perAcre',rate:0,gpa:0})",
    "Procion.compute({weight:-3,dos:0,form:'stock',stockPct:0,liquor:0})",
    "Grid.compute({paper:'a4',cell:'custom',customValue:-1,margin:-1})",
]
for expr in BOUNDS:
    out = run(expr)
    bad = finite_all(out)
    ok(f"boundary no NaN/Infinity: {expr[:28]}", not bad, str(bad))
    ok(f"boundary is error or finite: {expr[:28]}", ("error" in out) or not bad)

print(f"PASS {passed}  FAIL {len(fails)}")
if fails:
    for f in fails:
        print("  x " + f)
    sys.exit(1)
print("All independent checks passed.")
