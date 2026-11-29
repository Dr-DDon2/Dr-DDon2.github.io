/* Seating chart model: roster parsing, table geometry, a rule-based seating
   engine, CSV/print output and save/restore. Pure functions; no DOM here. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.SeatingPlan = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var BOARD = { w: 1000, h: 620 };
  var SEAT_MIN = 2;
  var SEAT_MAX = 16;

  function clamp(n, lo, hi) { return n < lo ? lo : (n > hi ? hi : n); }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }

  var seq = 0;
  function nextId(prefix) { seq += 1; return prefix + seq; }

  function makeGuest(name, group, meal) {
    return { id: nextId('g'), name: str(name), group: str(group), meal: str(meal), tableId: '', seat: null };
  }

  function makeTable(name, seats, shape, x, y) {
    return {
      id: nextId('t'), name: str(name) || 'Table', shape: shape === 'rect' ? 'rect' : 'round',
      seats: clamp(Math.round(Number(seats) || 8), SEAT_MIN, SEAT_MAX),
      x: typeof x === 'number' ? x : 500, y: typeof y === 'number' ? y : 310
    };
  }

  /* One guest per line. "Name", "Name, Group" or "Name, Group, Meal".
     Tabs work the same as commas, and quoted commas are respected. */
  function parseRoster(text) {
    var guests = [], warnings = [];
    var lines = String(text || '').split(/\r?\n/);
    var seen = {};
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) === '#') continue;
      var cols = splitLine(line);
      var name = str(cols[0]);
      if (!name) { warnings.push('Line ' + (i + 1) + ' has no name and was skipped.'); continue; }
      var key = name.toLowerCase();
      if (seen[key]) warnings.push('"' + name + '" appears more than once.');
      seen[key] = true;
      guests.push(makeGuest(name, cols[1], cols[2]));
    }
    return { guests: guests, warnings: warnings };
  }

  function splitLine(line) {
    var out = [], cur = '', quoted = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"') { quoted = !quoted; continue; }
      if (!quoted && (ch === ',' || ch === '\t')) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map(function (v) { return v.trim(); });
  }

  /* Seat positions around a table in board units, clockwise from the top.
     Round tables use a circle, rectangular tables walk the outline. */
  function seatPositions(table) {
    var seats = clamp(Math.round(Number(table.seats) || 8), SEAT_MIN, SEAT_MAX);
    var out = [], i;
    if (table.shape === 'rect') {
      var w = clamp(70 + seats * 8, 96, 190), h = 62;
      var perim = 2 * (w + h);
      for (i = 0; i < seats; i++) {
        var t = (i / seats) * perim;
        var x, y;
        if (t < w) { x = -w / 2 + t; y = -h / 2; }
        else if (t < w + h) { x = w / 2; y = -h / 2 + (t - w); }
        else if (t < 2 * w + h) { x = w / 2 - (t - w - h); y = h / 2; }
        else { x = -w / 2; y = h / 2 - (t - 2 * w - h); }
        out.push({ x: table.x + x, y: table.y + y });
      }
      return out;
    }
    var r = clamp(34 + seats * 2.4, 42, 82);
    for (i = 0; i < seats; i++) {
      var a = (-Math.PI / 2) + (i / seats) * Math.PI * 2;
      out.push({ x: table.x + Math.cos(a) * r, y: table.y + Math.sin(a) * r });
    }
    return out;
  }

  function tableRadius(table) {
    return table.shape === 'rect' ? 0 : clamp(34 + (table.seats || 8) * 2.4, 42, 82);
  }

  function pairs(list) {
    var out = [];
    (list || []).forEach(function (p) {
      if (!p) return;
      var a = Array.isArray(p) ? p[0] : p.a;
      var b = Array.isArray(p) ? p[1] : p.b;
      a = str(a).toLowerCase(); b = str(b).toLowerCase();
      if (a && b && a !== b) out.push([a, b]);
    });
    return out;
  }

  /* Greedy but predictable: clusters from "keep together" rules are seated as a
     block, whole groups are kept at one table while there is room, and
     "keep apart" pairs are separated afterwards if a free seat exists. */
  function autoArrange(guests, tables, opts) {
    var o = opts || {};
    var together = pairs(o.keepTogether);
    var apart = pairs(o.keepApart);
    var byName = {};
    guests.forEach(function (g) { byName[g.name.toLowerCase()] = g; });

    var occ = {};            /* tableId -> array of guestId or null */
    tables.forEach(function (t) { occ[t.id] = new Array(t.seats).fill(null); });
    var placed = {};         /* guestId -> {tableId, seat} */
    var warnings = [];

    function seatGuest(g, t, idx) {
      occ[t.id][idx] = g.id;
      placed[g.id] = { tableId: t.id, seat: idx };
    }
    function freeSeats(t) {
      var n = 0;
      for (var i = 0; i < occ[t.id].length; i++) if (!occ[t.id][i]) n++;
      return n;
    }
    function groupCount(t, group) {
      var n = 0;
      occ[t.id].forEach(function (id) {
        if (!id) return;
        var g = findGuest(id);
        if (g && g.group && g.group.toLowerCase() === group.toLowerCase()) n++;
      });
      return n;
    }
    function findGuest(id) {
      for (var i = 0; i < guests.length; i++) if (guests[i].id === id) return guests[i];
      return null;
    }

    /* locked seats from a saved plan */
    if (o.respectLocked !== false) {
      guests.forEach(function (g) {
        if (!g.tableId) return;
        var t = tables.filter(function (x) { return x.id === g.tableId; })[0];
        if (!t) return;
        var idx = Number(g.seat);
        if (!(idx >= 0 && idx < t.seats) || occ[t.id][idx]) return;
        seatGuest(g, t, idx);
      });
    }

    var remaining = guests.filter(function (g) { return !placed[g.id]; });

    /* union-find over "keep together" pairs */
    var parent = {};
    remaining.forEach(function (g) { parent[g.id] = g.id; });
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
    together.forEach(function (p) {
      var a = byName[p[0]], b = byName[p[1]];
      if (a && b && parent[a.id] && parent[b.id]) union(a.id, b.id);
    });
    var clusters = {};
    remaining.forEach(function (g) {
      var r = find(g.id);
      (clusters[r] = clusters[r] || []).push(g);
    });
    var clusterList = Object.keys(clusters).map(function (k) { return clusters[k]; });
    clusterList.sort(function (a, b) {
      if (b.length !== a.length) return b.length - a.length;
      return (a[0].name || '').localeCompare(b[0].name || '');
    });

    clusterList.forEach(function (cluster) {
      var group = cluster[0].group || '';
      var best = null, bestScore = -Infinity;
      tables.forEach(function (t) {
        var free = freeSeats(t);
        if (free < cluster.length) return;
        var score = 0;
        if (o.groupFirst !== false && group) score += groupCount(t, group) * 12;
        score += free * 0.4;                     /* spread the room rather than cramming one table */
        score -= Math.abs(free - cluster.length) * 0.15;
        if (score > bestScore) { bestScore = score; best = t; }
      });
      if (!best) {
        cluster.forEach(function (g) {
          /* fit what can fit, one by one, so a large cluster does not block seating */
          var target = null;
          tables.forEach(function (t) { if (!target && freeSeats(t) > 0) target = t; });
          if (target) {
            seatGuest(g, target, occ[target.id].indexOf(null));
            warnings.push('"' + g.name + '" had to be split from the rest of the group — no table had ' + cluster.length + ' free seats.');
          } else {
            warnings.push('"' + g.name + '" could not be seated — every table is full.');
          }
        });
        return;
      }
      cluster.forEach(function (g) {
        var idx = occ[best.id].indexOf(null);
        seatGuest(g, best, idx);
      });
    });

    /* keep-apart repair */
    apart.forEach(function (p) {
      var a = byName[p[0]], b = byName[p[1]];
      if (!a || !b) return;
      var pa = placed[a.id], pb = placed[b.id];
      if (!pa || !pb || pa.tableId !== pb.tableId) return;
      var moved = false;
      var target = null, targetFree = 0;
      for (var ti = 0; ti < tables.length; ti++) {
        var t = tables[ti];
        if (t.id === pb.tableId) continue;
        var free = freeSeats(t);
        if (free > targetFree) { targetFree = free; target = t; }
      }
      if (target) {
        occ[pb.tableId][pb.seat] = null;
        seatGuest(b, target, occ[target.id].indexOf(null));
        moved = true;
      }
      if (!moved) {
        warnings.push('"' + a.name + '" and "' + b.name + '" are still at the same table — no other table had a free seat.');
      }
    });

    var unseated = guests.filter(function (g) { return !placed[g.id]; }).map(function (g) { return g.id; });
    if (!tables.length && guests.length) warnings.push('There are no tables yet.');
    var capacity = tables.reduce(function (n, t) { return n + t.seats; }, 0);
    if (guests.length > capacity) warnings.push(guests.length + ' guests for ' + capacity + ' seats — add a table or more seats.');

    return { placed: placed, unseated: unseated, warnings: warnings };
  }

  /* Rule conflicts in the current (possibly hand-edited) arrangement. */
  function checkRules(guests, tables, rules) {
    var r = rules || {};
    var byName = {};
    guests.forEach(function (g) { byName[g.name.toLowerCase()] = g; });
    var tableName = {};
    tables.forEach(function (t) { tableName[t.id] = t.name; });
    var out = [];

    function tableOf(g) { return g && g.tableId ? g.tableId : null; }

    pairs(r.keepTogether).forEach(function (p) {
      var a = byName[p[0]], b = byName[p[1]];
      if (!a || !b) return;
      if (tableOf(a) !== tableOf(b) || !tableOf(a)) {
        out.push({
          type: 'together', severity: 'warn',
          message: a.name + ' and ' + b.name + ' should sit together but are ' +
            (tableOf(a) ? (tableName[tableOf(a)] || 'elsewhere') : 'unseated') + ' / ' +
            (tableOf(b) ? (tableName[tableOf(b)] || 'elsewhere') : 'unseated') + '.'
        });
      }
    });
    pairs(r.keepApart).forEach(function (p) {
      var a = byName[p[0]], b = byName[p[1]];
      if (!a || !b) return;
      if (tableOf(a) && tableOf(a) === tableOf(b)) {
        out.push({
          type: 'apart', severity: 'warn',
          message: a.name + ' and ' + b.name + ' should sit apart but are both at ' + (tableName[tableOf(a)] || 'one table') + '.'
        });
      }
    });
    guests.forEach(function (g) {
      if (g.tableId) {
        var t = tables.filter(function (x) { return x.id === g.tableId; })[0];
        if (!t) out.push({ type: 'orphan', severity: 'warn', message: g.name + ' is assigned to a table that no longer exists.' });
        else if (!(g.seat >= 0 && g.seat < t.seats)) out.push({ type: 'seat', severity: 'warn', message: g.name + ' is in a seat that no longer exists at ' + t.name + '.' });
      }
    });
    return out;
  }

  function placeGuest(guests, tables, guestId, tableId, seat) {
    var g = null, t = null, i;
    for (i = 0; i < guests.length; i++) if (guests[i].id === guestId) g = guests[i];
    for (i = 0; i < tables.length; i++) if (tables[i].id === tableId) t = tables[i];
    if (!g || !t) return false;
    seat = Number(seat);
    if (!(seat >= 0 && seat < t.seats)) return false;
    /* one guest per seat: whoever is already there goes back to the unassigned list */
    guests.forEach(function (other) {
      if (other.id !== g.id && other.tableId === t.id && Number(other.seat) === seat) {
        other.tableId = ''; other.seat = null;
      }
    });
    g.tableId = t.id; g.seat = seat;
    return true;
  }

  function unassign(guests, guestId) {
    guests.forEach(function (g) {
      if (g.id === guestId) { g.tableId = ''; g.seat = null; }
    });
  }

  function seatLabel(index) { return String(index + 1); }

  function toCsv(guests, tables) {
    var rows = [['Table', 'Seat', 'Name', 'Group', 'Meal']];
    tables.forEach(function (t) {
      var seated = guests.filter(function (g) { return g.tableId === t.id; })
        .sort(function (a, b) { return Number(a.seat) - Number(b.seat); });
      if (!seated.length) rows.push([t.name, '', '(empty table)', '', '']);
      seated.forEach(function (g) {
        rows.push([t.name, seatLabel(Number(g.seat)), g.name, g.group, g.meal]);
      });
    });
    guests.filter(function (g) { return !g.tableId; }).forEach(function (g) {
      rows.push(['Unassigned', '', g.name, g.group, g.meal]);
    });
    return rows.map(function (r) {
      return r.map(function (cell) {
        var v = cell === null || cell === undefined ? '' : String(cell);
        return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(',');
    }).join('\n') + '\n';
  }

  /* What the printed sheet shows: the room table by table, then A→Z find-your-seat. */
  function printModel(guests, tables) {
    var byTable = tables.map(function (t) {
      var rows = [];
      for (var i = 0; i < t.seats; i++) {
        var g = null;
        guests.forEach(function (x) { if (x.tableId === t.id && Number(x.seat) === i) g = x; });
        rows.push({ seat: i + 1, name: g ? g.name : '', group: g ? g.group : '', meal: g ? g.meal : '', empty: !g });
      }
      return { id: t.id, name: t.name, shape: t.shape, seats: t.seats, rows: rows };
    });
    var alphabetical = guests.filter(function (g) { return g.tableId; }).slice().sort(function (a, b) {
      return a.name.localeCompare(b.name);
    }).map(function (g) {
      var t = tables.filter(function (x) { return x.id === g.tableId; })[0];
      return { name: g.name, table: t ? t.name : '—', seat: Number(g.seat) + 1, group: g.group };
    });
    var unseated = guests.filter(function (g) { return !g.tableId; }).map(function (g) { return g.name; });
    return { tables: byTable, alphabetical: alphabetical, unseated: unseated };
  }

  function stats(guests, tables) {
    var seats = tables.reduce(function (n, t) { return n + t.seats; }, 0);
    var seated = guests.filter(function (g) { return !!g.tableId; }).length;
    return {
      tables: tables.length, guests: guests.length, seats: seats,
      seated: seated, unseated: guests.length - seated, free: Math.max(0, seats - seated)
    };
  }

  function serialize(guests, tables, rules) {
    return JSON.stringify({
      version: 1, savedAt: new Date().toISOString(),
      tables: tables.map(function (t) { return { name: t.name, shape: t.shape, seats: t.seats, x: t.x, y: t.y }; }),
      guests: guests.map(function (g) {
        var ti = tables.map(function (t) { return t.id; }).indexOf(g.tableId);
        return { name: g.name, group: g.group, meal: g.meal, table: ti, seat: g.seat };
      }),
      rules: {
        keepTogether: (rules && rules.keepTogether) || [],
        keepApart: (rules && rules.keepApart) || [],
        groupFirst: rules && rules.groupFirst !== undefined ? !!rules.groupFirst : true,
        eventName: rules && rules.eventName !== undefined ? String(rules.eventName) : ''
      }
    });
  }

  function deserialize(json) {
    var data = typeof json === 'string' ? JSON.parse(json) : json;
    if (!data || !Array.isArray(data.guests) || !Array.isArray(data.tables)) throw new Error('Not a seating chart file.');
    var tables = data.tables.map(function (t) { return makeTable(t.name, t.seats, t.shape, t.x, t.y); });
    var taken = {};
    var guests = data.guests.map(function (g) {
      var guest = makeGuest(g.name, g.group, g.meal);
      var ti = Number(g.table);
      var seat = Number(g.seat);
      /* A backup can be older, hand-edited or truncated. Only restore a seat
         that exists on that table and is not already occupied, so a corrupt
         file cannot put two people on one chair or leave a seat index that
         no table has. */
      if (ti >= 0 && ti < tables.length && g.seat !== null && g.seat !== undefined &&
          isFinite(seat) && Math.floor(seat) === seat && seat >= 0 && seat < tables[ti].seats) {
        var key = tables[ti].id + ':' + seat;
        if (!taken[key]) {
          taken[key] = true;
          guest.tableId = tables[ti].id;
          guest.seat = seat;
        }
      }
      return guest;
    });
    return {
      guests: guests, tables: tables,
      rules: {
        keepTogether: (data.rules && data.rules.keepTogether) || [],
        keepApart: (data.rules && data.rules.keepApart) || [],
        groupFirst: !data.rules || data.rules.groupFirst === undefined ? true : !!data.rules.groupFirst,
        eventName: data.rules && data.rules.eventName !== undefined ? String(data.rules.eventName) : ''
      }
    };
  }

  /* A small, realistic starting room so the planner is usable on first load. */
  function samplePlan() {
    var tables = [];
    var names = ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5', 'Table 6'];
    var coords = [[210, 170], [500, 140], [790, 175], [230, 450], [520, 470], [800, 445]];
    for (var i = 0; i < 6; i++) {
      tables.push(makeTable(names[i], 8, 'round', coords[i][0], coords[i][1]));
    }
    var roster = [
      'Alice Nguyen, Family, Chicken', 'Ben Nguyen, Family, Chicken', 'Chloe Nguyen, Family, Vegetarian',
      'Daniel Park, Family, Beef', 'Ella Park, Family, Chicken', 'Frank Park, Kids, Chicken',
      'Grace Kim, Work, Vegetarian', 'Henry Kim, Work, Beef', 'Iris Kim, Work, Fish',
      'Jack Lee, Work, Chicken', 'Kate Lee, Work, Vegetarian', 'Liam Lee, Work, Beef',
      'Mia Chen, College, Chicken', 'Noah Chen, College, Vegetarian', 'Olivia Chen, College, Fish',
      'Peter Chen, College, Beef', 'Quinn Walsh, Neighbours, Chicken', 'Ruby Walsh, Neighbours, Vegetarian',
      'Sam Ortiz, Neighbours, Fish', 'Tara Ortiz, Neighbours, Beef'
    ];
    var parsed = parseRoster(roster.join('\n'));
    return { tables: tables, guests: parsed.guests };
  }

  return {
    BOARD: BOARD,
    SEAT_MIN: SEAT_MIN,
    SEAT_MAX: SEAT_MAX,
    makeGuest: makeGuest,
    makeTable: makeTable,
    parseRoster: parseRoster,
    seatPositions: seatPositions,
    tableRadius: tableRadius,
    autoArrange: autoArrange,
    checkRules: checkRules,
    placeGuest: placeGuest,
    unassign: unassign,
    toCsv: toCsv,
    printModel: printModel,
    stats: stats,
    serialize: serialize,
    deserialize: deserialize,
    samplePlan: samplePlan
  };
});
