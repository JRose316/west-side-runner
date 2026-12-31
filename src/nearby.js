// Finds places to run near someone who isn't near our hand-picked routes: named trails, paths round parks, and running tracks.
// It reads the same free map tiles the map is drawn from (OpenFreeMap, © OpenStreetMap contributors), so there's no extra service to ask.
// The map shows what's there, not where people run, so these are never called popular.

import { PbfReader } from "pbf";
import { VectorTile } from "@mapbox/vector-tile";
import clip from "polygon-clipping";
import { encode, guessRoute } from "./paths.js";
import { lengthOf, miles, thin } from "./route.js";

const MAP = "https://tiles.openfreemap.org/planet", ZOOM = 14; // the first zoom with every path, track and park name
const NEAR = 2.5, FARTHER = 4.5; // miles to look around, and again if that finds too little
const LAP = 400 / 1609.34, LAPS = 8;
const SKIP = /^#|private|alley|driveway|sidewalk|parking|horse|\bdog\b|^(red|blue|yellow|white|green|orange|purple|pink|black) (trail|loop|scout)|equestrian|bridle|mountain bike|\b(street|avenue|boulevard|lane|drive|road)( (north|south|east|west))?$/i; // not somewhere to go for a run
const PAVED = /greenway|\briver|\brail|canal|towpath|parkway|recreation|bike|multi|lake|creek/i; // hiking trails are left out, unless the name says it's an easier kind
const SHORT = 0.8, LONG = 2.5; // miles, for a trail one way

// ─── Reading the map tiles ─────────────────────────────────────────────────────
const tileOf = (lat, lon) => { const n = 2 ** ZOOM, s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
let address;
async function readTile(x, y) {
  address ||= fetch(MAP, { signal:AbortSignal.timeout(8000) }).then(r => r.json()).then(j => j.tiles[0]).catch(err => { address = null; throw err; });
  const res = await fetch((await address).replace("{z}", ZOOM).replace("{x}", x).replace("{y}", y), { signal:AbortSignal.timeout(10000) });
  return res.ok ? readFeatures(await res.arrayBuffer(), x, y) : [];
}
const WANTED = { landuse:p => p.class === "track", landcover:p => p.subclass === "park", poi:p => p.name && /^(park|school|college|stadium|sports_centre)$/.test(p.subclass || p.class) || p.name && p.class === "park", transportation_name:p => !!p.name };
export function readFeatures(bytes, x, y) {
  const layers = new VectorTile(new PbfReader(bytes)).layers, out = [];
  for (const [kind, wanted] of Object.entries(WANTED)) for (let i = 0; i < (layers[kind]?.length || 0); i++) {
    const f = layers[kind].feature(i);
    if (wanted(f.properties)) out.push({ kind, name:f.properties.name_en || f.properties.name, path:f.properties.class === "path", type:f.properties.subclass || f.properties.class, shape:f.toGeoJSON(x, y, ZOOM).geometry });
  }
  return out;
}

const flip = line => line.map(([lon, lat]) => [lat, lon]);
const many = ({ type, coordinates }) => type.startsWith("Multi") ? coordinates : [coordinates];
const inside = ([lat, lon], ring) => ring.reduce((odd, [a, b], i) => { const [c, d] = ring.at(i - 1); return (b > lon) !== (d > lon) && lat < (c - a) * (lon - b) / (d - b) + a ? !odd : odd; }, false);
const center = ring => [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2);
const nearest = (list, p) => list.reduce((best, q) => { const d = miles(q, p); return d < best.d ? { d, q } : best; }, { d:Infinity });

// ─── Trails: pieces with the same name, joined up ──────────────────────────────
function trails(features, me) {
  const named = {}, sure = new Set(), all = features.filter(f => f.kind === "transportation_name" && /^(Multi)?LineString$/.test(f.shape.type));
  const streets = new Set(all.filter(f => !f.path).map(f => f.name.toLowerCase())); // a path with a street's name is its sidewalk
  for (const f of all) if (f.path && !streets.has(f.name.toLowerCase()) && (f.type !== "path" || PAVED.test(f.name)) && !SKIP.test(f.name)) {
    if (f.type === "cycleway" || PAVED.test(f.name)) sure.add(f.name.toLowerCase()); // likely smooth enough to run on
    (named[f.name.toLowerCase()] ||= Object.assign([], { called:f.name })).push(...many(f.shape).map(flip));
  }
  return Object.values(named).flatMap(lines => {
    if (lines.reduce((n, l) => n + lengthOf(l), 0) < SHORT) return [];
    const spots = [], ids = new Map(), next = []; // each point of the trail, and the ones it leads to
    const id = p => { const key = p.map(v => v.toFixed(4)).join(); if (!ids.has(key)) { ids.set(key, spots.length); spots.push(p); next.push([]); } return ids.get(key); };
    const join = (a, b) => { if (a !== b) { const d = miles(spots[a], spots[b]); next[a].push([b, d]); next[b].push([a, d]); } };
    const ends = lines.flatMap(l => { const at = l.map(id); at.slice(1).forEach((b, i) => join(at[i], b)); return [at[0], at.at(-1)]; });
    for (const e of ends) spots.forEach((p, i) => { if (i !== e && miles(p, spots[e]) < 0.03) join(e, i); }); // the map tiles cut lines where they meet
    const start = nearest(spots, me), from = spots.indexOf(start.q), done = new Map([[from, { d:0 }]]), open = new Set([from]);
    while (open.size) { // the shortest way to every other point, then keep the one furthest off
      const at = [...open].reduce((a, b) => done.get(a).d <= done.get(b).d ? a : b); open.delete(at);
      for (const [to, d] of next[at]) { const all = done.get(at).d + d; if (all <= LONG && all < (done.get(to)?.d ?? Infinity)) { done.set(to, { d:all, by:at }); open.add(to); } }
    }
    let [end, { d }] = [...done].reduce((a, b) => b[1].d > a[1].d ? b : a); const path = [];
    if (d < SHORT) return [];
    for (; end !== undefined; end = done.get(end).by) path.unshift(spots[end]);
    return { kind:"trail", sure:sure.has(lines.called.toLowerCase()), name:lines.called, path, back:true, away:start.d };
  });
}

// ─── Parks: the path or streets round the edge ─────────────────────────────────
function parks(features, me) {
  const pieces = features.filter(f => f.kind === "landcover").flatMap(f => many(f.shape)), signs = features.filter(f => f.kind === "poi" && f.type === "park" || f.type === "nature_reserve").map(f => ({ name:f.name, at:flip([f.shape.coordinates])[0] }));
  if (!pieces.length) return [];
  const used = new Set();
  return clip.union(...pieces.map(p => [p])).flatMap(([outer]) => {
    const ring = flip(outer), long = lengthOf(ring);
    if (long < SHORT || long > 7) return []; // miles round
    const middle = center(ring), sign = signs.filter(s => inside(s.at, ring) && !used.has(s.name)).sort((a, b) => miles(a.at, middle) - miles(b.at, middle))[0];
    if (!sign || /\b(pool|playground|zoo|golf|cemetery)\b/i.test(sign.name)) return [];
    used.add(sign.name);
    const { d, q } = nearest(ring, me), i = ring.indexOf(q);
    return { kind:"park", name:sign.name, ring:[...ring.slice(i, -1), ...ring.slice(0, i), q], away:inside(me, ring) ? 0 : d };
  });
}

// The map tiles cut the corners off something this small, so draw a standard track instead: two straights of 84.4 meters
// and two half circles, 400 meters in all, turned the way this one lies
function oval([lat, lon], shape) {
  const up = 1609.34 * 69.09, side = up * Math.cos(lat * Math.PI / 180), flat = shape.map(([a, b]) => [(b - lon) * side, (a - lat) * up]);
  const across = turn => { const v = flat.map(([x, y]) => y * Math.cos(turn) - x * Math.sin(turn)); return Math.max(...v) - Math.min(...v); };
  const turn = Array.from({ length:60 }, (_, i) => i * Math.PI / 60).reduce((a, b) => across(b) < across(a) ? b : a); // it's narrowest across the straights
  const half = 84.39 / 2, r = (400 - 84.39 * 2) / (2 * Math.PI), points = [];
  for (const end of [0, 1]) for (let i = 0; i <= 12; i++) { const t = (i / 12 - 0.5 + end) * Math.PI; points.push([(end ? -half : half) + r * Math.cos(t), r * Math.sin(t)]); }
  return [...points, points[0]].map(([x, y]) => [lat + (x * Math.sin(turn) + y * Math.cos(turn)) / up, lon + (x * Math.cos(turn) - y * Math.sin(turn)) / side]);
}
// ─── Running tracks: 400 meters round ──────────────────────────────────────────
function tracks(features, me) {
  const pieces = features.filter(f => f.kind === "landuse").flatMap(f => many(f.shape)), signs = features.filter(f => f.kind === "poi").map(f => ({ name:f.name, at:flip([f.shape.coordinates])[0] }));
  if (!pieces.length) return [];
  return clip.union(...pieces.map(p => [p])).flatMap(([outer]) => {
    const shape = flip(outer), long = lengthOf(shape);
    if (long < LAP * 0.93 || long > LAP * 1.25) return [];
    const [a, b] = center(shape), sign = signs.map(s => ({ ...s, d:miles(s.at, [a, b]) })).sort((x, y) => x.d - y.d)[0], ring = oval([a, b], shape);
    return { kind:"track", name:sign?.d < 0.3 ? `Track at ${sign.name}` : "Running track", path:Array.from({ length:LAPS }, (_, i) => ring.slice(i ? 1 : 0)).flat(), laps:LAPS, away:miles([a, b], me) };
  });
}

// Everything of each kind, nearest first
export function placesIn(features, me) {
  const near = list => list.sort((a, b) => a.away - b.away || (a.name < b.name ? -1 : 1));
  return { trails:near(trails(features, me)), parks:near(parks(features, me)), tracks:near(tracks(features, me)) };
}

export async function featuresNear([lat, lon], far = NEAR) {
  const up = far / 69.09, side = up / Math.cos(lat * Math.PI / 180), [x1, y1] = tileOf(lat + up, lon - side).map(Math.floor), [x2, y2] = tileOf(lat - up, lon + side).map(Math.floor), wanted = [];
  for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) wanted.push([x, y]);
  return (await Promise.all(wanted.map(([x, y]) => readTile(x, y)))).flat();
}

// How much of a path is run twice, from 0 to 1. A good way round a park hardly repeats itself
export function doubled(path) {
  const seen = new Set(); let again = 0;
  path.slice(1).forEach((p, i) => { const key = [path[i], p].map(q => q.map(v => v.toFixed(5)).join()).sort().join(); if (seen.has(key)) again += miles(path[i], p); seen.add(key); });
  return again / (lengthOf(path) || 1);
}
const ASK = " Check that it's open to the public.";
const asRoute = ({ kind, name, path, back, away }) => ({ id:`near-${kind}-${name}-${path[0].map(v => v.toFixed(3)).join()}`, popular:true, near:true, name, line:encode(path), back:!!back, away, miles:lengthOf(path) * (back ? 2 : 1),
  ...(kind === "track" && { note:`This is ${LAPS} laps. Runners usually go counterclockwise on a track.${ASK}` }) });

/* Up to 8 places near you: trails and tracks straight away, then parks one at a time, because each needs a check that you can really run round it.
   onFound(routes) is called each time there's more. Resolves to the finished list */
export async function findNearby(me, onFound = () => {}, stopped = () => false) {
  let found = placesIn(await featuresNear(me), me);
  if (found.trails.length + found.tracks.length + found.parks.length < 4) found = placesIn(await featuresNear(me, FARTHER), me);
  const smooth = found.trails.filter(t => t.sure).slice(0, 3), list = [...(smooth.length ? smooth : found.trails.slice(0, 1)), ...found.tracks.slice(0, 2)].map(asRoute).sort((a, b) => a.away - b.away);
  if (stopped()) return list;
  if (list.length) onFound([...list]);
  let good = 0;
  for (const p of found.parks.slice(0, 6)) {
    if (good === 3 || stopped()) break;
    const way = await guessRoute([{ path:p.ring, pixel:0.003 }], { home:p.ring[0], paths:0.4, quick:true }), ways = way && [...way.path.slice(0, -1), way.path[0]];
    if (!way || way.score > 185 || doubled(way.path) > 0.2) continue;
    list.push(asRoute({ ...p, name:`${p.name} loop`, path:ways })); good++;
    if (!stopped()) onFound([...list]);
  }
  return list;
}
