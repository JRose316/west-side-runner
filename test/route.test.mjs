import test from "node:test";
import assert from "node:assert/strict";
import { directionWords, heading, isClockwise, isLoop, lengthOf, miles, pickRun, piecesOf, smooth, sunAt, thereAndBack } from "../src/route.js";
import { decode, encode, keyPoints, nameOf, withoutSpurs } from "../src/paths.js";
import { keepRoute, pathOf, renameRoute } from "../src/saved.js";
import { popularNear } from "../src/popular.js";
import { CITIES } from "../src/cities.js";
import { doubled, placesIn } from "../src/nearby.js";

const nice = { t:55, feels:55, dew:40, h:50, p:0, rainRate:0, w:14, gust:18, wd:0, u:1, aqi:30, cloud:100 };
const day = (change = () => ({}), date = "2026-12-31T05:00:00Z") => Array.from({ length:25 }, (_, hr) => ({ hr, date:new Date(Date.parse(date) + hr * 36e5), ...nice, ...change(hr) }));
const north = [[40.78, -73.98], [40.80, -73.98], [40.816, -73.98]]; // about 2.5 miles due north
const square = [[40.78, -73.98], [40.80, -73.98], [40.80, -73.96], [40.78, -73.96], [40.78, -73.98]]; // clockwise: up, right, down, left

test("distance, direction and loops", () => {
  assert.ok(Math.abs(lengthOf(north) - 2.487) < 0.01);
  assert.ok(Math.abs(heading(north[0], north[1])) < 0.01);
  assert.ok(isLoop(square) && !isLoop(north) && isClockwise(square) && !isClockwise([...square].reverse()));
  const pieces = piecesOf(square);
  assert.ok(Math.abs(pieces.reduce((n, p) => n + p.length, 0) - lengthOf(square)) < 1e-9);
  assert.deepEqual(pieces.at(-1).to, square.at(-1));
});

test("wind in your face costs, wind behind you helps, and a round trip about evens out", () => {
  const at = (path, wd) => pickRun(path, day(() => ({ wd })), { pace:540, loop:false }).best;
  const face = at(north, 0), side = at(north, 90), push = at(north, 180), both = at(thereAndBack(north), 0);
  assert.ok(face.raw < side.raw - 3 && push.raw > side.raw + 1, `${face.raw} ${side.raw} ${push.raw}`);
  assert.ok(Math.abs(both.raw - side.raw) < 6);
  assert.ok(at(thereAndBack(north), 0).raw > at(thereAndBack(north), 180).raw, "into the wind first is better");
  assert.match(directionWords(both, false).detail, /in your face on the first half and behind you on the way home/);
  assert.equal(directionWords(both, false).headline, "Set off north");
});

test("a loop picks the way round that faces the wind first", () => {
  const up = pickRun(square, day(() => ({ wd:45 })), { pace:540 }), down = pickRun(square, day(() => ({ wd:180 })), { pace:540 });
  assert.ok(up.loop && up.other && up.best.raw >= up.other.raw);
  assert.ok(down.best.raw >= down.other.raw);
  const west = pickRun(square, day(() => ({ wd:0 })), { pace:540 }), words = directionWords(west.best, true).headline;
  assert.equal(west.best.turned, false); assert.equal(words, "Go clockwise, starting north");
});

test("the best start follows the wind as it turns", () => {
  // A north wind until 1 PM, then from the south: go north when it's behind you
  const { best } = pickRun(north, day(hr => ({ wd:hr < 13 ? 0 : 180 })), { pace:540 });
  assert.ok(best.start >= 12.5, `started at ${best.start}`);
});

test("only times still to come, done by 11 PM, and daylight if asked", () => {
  const today = pickRun(north, day(), { pace:540, now:14.1 });
  assert.equal(today.runs[0].start, 14.25);
  assert.ok(today.runs.at(-1).end <= 23);
  assert.equal(pickRun(north, day(), { pace:540, now:22.9 }).best, null);
  const lit = pickRun(north, day(), { pace:540, sunTimes:{ sunrise:7.3, sunset:16.6 }, daylightOnly:true });
  assert.ok(lit.runs[0].start >= 7.3 && lit.runs.at(-1).end <= 16.6);
  assert.equal(pickRun([north[0], north[0]], day(), { pace:540 }).best, null);
});

test("the sun is where it should be", () => {
  const noon = sunAt(new Date("2026-12-31T17:00:00Z"), 40.78, -73.98), june = sunAt(new Date("2026-06-21T17:00:00Z"), 40.78, -73.98);
  assert.ok(Math.abs(noon.height - 26.2) < 0.5 && Math.abs(noon.from - 180) < 2);
  assert.ok(Math.abs(june.height - 72.7) < 0.7);
  const dawn = sunAt(new Date("2026-12-31T12:20:00Z"), 40.78, -73.98); // sunrise in New York is 7:20 AM
  assert.ok(Math.abs(dawn.height) < 1.2 && dawn.from > 115 && dawn.from < 125);
});

test("low sun in your eyes costs a little, unless it's cloudy", () => {
  const south = [[40.80, -73.98], [40.785, -73.995]]; // southwest, toward the winter sunset
  const run = cloud => pickRun(south, day(() => ({ cloud, w:3, gust:3 })), { pace:540 }).runs.find(r => r.start === 15.75);
  assert.ok(run(0).glare > 0.5 && run(100).glare === 0 && run(0).raw < run(100).raw);
});

test("a dangerous hour caps the score, and missing wind direction doesn't break it", () => {
  assert.ok(pickRun(north, day(() => ({ storm:true })), { pace:540 }).best.score <= 20);
  const { best } = pickRun(north, day(() => ({ wd:null })), { pace:540 });
  assert.ok(Number.isFinite(best.raw) && best.wd === null);
});

test("a wobbly line comes out about as long as the straight one, with the same ends", () => {
  const wobbly = Array.from({ length:200 }, (_, i) => [40.78 + i * 0.0002, -73.98 + (i % 199 ? 0.0002 * Math.sin(i * 1.7) : 0)]), straight = lengthOf([wobbly[0], wobbly.at(-1)]);
  const calm = smooth(wobbly, 0.04);
  assert.ok(lengthOf(wobbly) > straight * 1.2, "the drawing itself is too long");
  assert.ok(lengthOf(calm) < straight * 1.02, `${lengthOf(calm)} against ${straight}`);
  assert.deepEqual([calm[0], calm.at(-1)], [wobbly[0], wobbly.at(-1)]);
  assert.ok(Math.abs(lengthOf(smooth(north, 0.05)) - lengthOf(north)) < 0.01);
});

test("reading paths, and finding the corners of a rough drawing", () => {
  assert.deepEqual(decode("_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI").map(p => p.map(v => +v.toFixed(3))), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  const spur = [[40.78, -73.98], [40.781, -73.98], [40.781, -73.979], [40.781, -73.98], [40.783, -73.98]];
  assert.equal(withoutSpurs(spur).length, 3);
  const rough = square.slice(1).flatMap((b, i) => Array.from({ length:30 }, (_, k) => [0, 1].map(d => square[i][d] + (b[d] - square[i][d]) * k / 30 + 0.0004 * Math.sin(k + i * 30 + d)))).concat([square[0]]);
  const corners = keyPoints([square[0], ...rough.slice(1)], 0.15);
  for (const c of square) assert.ok(corners.some(p => lengthOf([p, c]) < 0.12), `no stop near the corner ${c}`);
  assert.ok(corners.length <= 9);
});

test("saved routes: no doubles, names stick, and changing a fresh one replaces it", () => {
  assert.deepEqual(decode(encode(square)), square);
  let { route:a, list } = keepRoute([], { path:north, name:"Broadway" }, 1);
  assert.deepEqual(pathOf(a), north); assert.equal(a.name, "Broadway");
  ({ list } = keepRoute(list, { path:square, name:"Park loop" }, 2)); assert.equal(list.length, 2);
  list = renameRoute(list, a.id, "  Morning   run "); list = renameRoute(list, a.id, "   ");
  ({ list } = keepRoute(list, { path:north, name:"Broadway" }, 3)); assert.deepEqual(list.map(r => r.name), ["Morning run", "Park loop"]);
  ({ list } = keepRoute(list, { path:[...north, [40.82, -73.98]], name:"Broadway", id:a.id }, 4)); assert.deepEqual(list.map(r => r.name), ["Morning run", "Park loop"]);
  ({ list } = keepRoute(list, { path:north, back:true, name:"Broadway" }, 5)); assert.equal(list.length, 3); assert.ok(Math.abs(list[0].miles - 2 * lengthOf(north)) < 1e-9);
  assert.equal(nameOf([{ street_names:["NY 9A", "West Street"], length:2 }, { street_names:["Broadway"], length:1 }, { length:5 }], true), "West Street loop");
});

test("popular routes are the right length, and only offered nearby", () => {
  const { city, routes } = popularNear({ lat:40.79, lon:-73.98 }), long = Object.fromEntries(routes.map(r => [r.id, lengthOf(pathOf(r))]));
  assert.equal(city, "New York"); assert.equal(popularNear({ lat:41.88, lon:-87.63 }).city, "Chicago"); assert.equal(popularNear({ lat:40.04, lon:-76.31 }), null); // Lancaster, Pennsylvania
  assert.equal(popularNear({ lat:41.03, lon:-73.76 }).close, false); // White Plains: near the city, not near its routes
  for (const [id, want] of [["reservoir", 1.58], ["parkfull", 6.1], ["prospect", 3.36]]) assert.ok(Math.abs(long[id] - want) < 0.06, `${id} is ${long[id]}`);
  assert.ok(isLoop(pathOf(routes[0])) && !isClockwise(pathOf(routes[0])), "the reservoir goes counterclockwise");
});

// ─── Places nearby ───
const line = (name, coordinates, more = {}) => ({ kind:"transportation_name", name, path:true, type:"cycleway", shape:{ type:"LineString", coordinates }, ...more });
const box = (kind, lon, lat, w, h) => ({ kind, shape:{ type:"Polygon", coordinates:[[[lon, lat], [lon + w, lat], [lon + w, lat + h], [lon, lat + h], [lon, lat]]] } });
const sign = (name, lon, lat, type = "park") => ({ kind:"poi", name, type, shape:{ type:"Point", coordinates:[lon, lat] } });
test("nearby trails are joined up where the map cuts them, and sidewalks are left out", () => {
  const { trails } = placesIn([line("River Trail", [[-76.30, 40.01], [-76.29, 40.01]]), line("River trail", [[-76.2899, 40.01], [-76.27, 40.01]]), line("Main Street", [[-76.30, 40], [-76.27, 40]]), line("Broadway", [[-76.30, 40], [-76.27, 40]]), line("Broadway", [[-76.30, 40], [-76.29, 40]], { path:false })], [40, -76.30]);
  assert.deepEqual(trails.map(t => t.name), ["River Trail"]); assert.ok(Math.abs(lengthOf(trails[0].path) - 1.59) < 0.03 && trails[0].back);
});
test("a nearby park in two pieces is one park, and needs a name", () => {
  const { parks } = placesIn([box("landcover", -76.30, 40, 0.006, 0.006), box("landcover", -76.295, 40, 0.006, 0.006), sign("Long Park", -76.294, 40.003), box("landcover", -76.27, 40, 0.01, 0.006)], [40, -76.31]);
  assert.deepEqual(parks.map(p => p.name), ["Long Park"]); assert.ok(Math.abs(lengthOf(parks[0].ring) - 1.99) < 0.05);
});
test("a nearby track is 2 miles of laps, counterclockwise", () => {
  const { tracks } = placesIn([box("landuse", -76.30, 40, 0.0016, 0.0008), box("landuse", -76.29, 40, 0.01, 0.005), sign("Hill School", -76.30, 40.001, "school")], [40, -76.30]);
  assert.deepEqual(tracks.map(t => t.name), ["Track at Hill School"]); assert.ok(Math.abs(lengthOf(tracks[0].path) - 1.988) < 0.01 && !isClockwise(tracks[0].path) && isLoop(tracks[0].path));
});
test("going round again counts as doubled", () => { assert.ok(doubled([[40, -76], [40, -75.99], [40, -76]]) > 0.4); assert.equal(doubled([[40, -76], [40, -75.99], [40.01, -75.99]]), 0); });
test("every hand-picked route makes sense", () => {
  const ids = new Set();
  for (const { name, at, routes } of CITIES) {
    assert.ok(routes.length >= 2, `${name} has ${routes.length}`);
    for (const r of routes) {
      const path = pathOf(r), long = lengthOf(path);
      assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
      assert.ok(long > 0.4 && long < 11, `${r.id} is ${long} miles`); assert.ok(miles(path[0], at) < 32, `${r.id} is far from ${name}`);
      if (/\bloop(,|$)/.test(r.name)) assert.ok(isLoop(path), `${r.id} should end where it starts`);
    }
  }
  assert.equal(popularNear({ lat:32.755, lon:-97.33 }).city, "Fort Worth"); assert.equal(popularNear({ lat:32.80, lon:-96.80 }).city, "Dallas");
  assert.ok(popularNear({ lat:39.8000, lon:-86.1460 }).close, "beside a long straight trail in Indianapolis");
});
