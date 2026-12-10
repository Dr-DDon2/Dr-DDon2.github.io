#!/usr/bin/env node
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
const Concrete = require(path.join(ROOT, 'assets/js/calc-concrete.js'));
const Seller = require(path.join(ROOT, 'assets/js/calc-seller.js'));
const Sens = require(path.join(ROOT, 'assets/js/calc-sens.js'));
const Trucking = require(path.join(ROOT, 'assets/js/calc-trucking.js'));
const Gravel = require(path.join(ROOT, 'assets/js/calc-gravel.js'));
const Cobra = require(path.join(ROOT, 'assets/js/calc-cobra.js'));
const Ev = require(path.join(ROOT, 'assets/js/calc-ev.js'));
const Stair = require(path.join(ROOT, 'assets/js/calc-stair.js'));
const Battery = require(path.join(ROOT, 'assets/js/calc-battery.js'));
const Streamer = require(path.join(ROOT, 'assets/js/calc-streamer.js'));
const Print3D = require(path.join(ROOT, 'assets/js/calc-print3d.js'));
const ExifScan = require(path.join(ROOT, 'assets/js/exif-scan.js'));
const Generator = require(path.join(ROOT, 'assets/js/calc-generator.js'));
const Towing = require(path.join(ROOT, 'assets/js/calc-towing.js'));
const Aquarium = require(path.join(ROOT, 'assets/js/calc-aquarium.js'));
const Pool = require(path.join(ROOT, 'assets/js/calc-pool.js'));
const DcWire = require(path.join(ROOT, 'assets/js/calc-dcwire.js'));
const Epoxy = require(path.join(ROOT, 'assets/js/calc-epoxy.js'));
const Tile = require(path.join(ROOT, 'assets/js/calc-tile.js'));
const Sprayer = require(path.join(ROOT, 'assets/js/calc-sprayer.js'));
const Procion = require(path.join(ROOT, 'assets/js/calc-procion.js'));
const Chord = require(path.join(ROOT, 'assets/js/guitar-chord.js'));
const Seating = require(path.join(ROOT, 'assets/js/seating-plan.js'));
const Grid = require(path.join(ROOT, 'assets/js/grid-paper.js'));
const Signal = require(path.join(ROOT, 'assets/js/signal-codec.js'));
const { runAll } = require('./cases.js');

const r = runAll(Concrete, Seller, Sens, Trucking, Gravel, Cobra, Ev, Stair, Battery, Streamer, Print3D, ExifScan,
  Generator, Towing, Aquarium, Pool, DcWire, Epoxy, Tile, Sprayer, Procion, Chord, Seating, Grid, Signal);
console.log(`PASS ${r.pass}  FAIL ${r.fails.length}`);
if (r.fails.length) {
  r.fails.forEach(f => console.log('  x ' + f));
  process.exit(1);
}
console.log('All calculation checks passed.');
