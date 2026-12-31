// Turns a rough drawing into the route it most likely means, for the route trial. The drawing is only a hint:
// a wobble into the river lands back on the riverside path, and a rough box round a park becomes the streets around it.
// Paths come from Stadia Maps, which runs Valhalla. It knows our site by its address, so there's no key in the code: the
// address has to be added at client.stadiamaps.com (localhost works without). Until it is, the trial page falls back to the
// free Valhalla server run by FOSSGIS, a nonprofit. That one is for trying things out only (one request a second, no promises),
// so the live site never uses it.

import { lengthOf, miles, piecesOf } from "./route.js";

import { decode } from "./line.js";
export { decode, encode } from "./line.js";
// gap: milliseconds between requests. most: places in one request. Each request to Stadia uses 20 of the month's credits, however many places are in it
const STADIA = { by:["Stadia Maps", "https://stadiamaps.com/attribution/"], url:"https://api.stadiamaps.com/route/v1", gap:0, most:50 };
const FREE = { by:["Valhalla and FOSSGIS", "https://valhalla.openstreetmap.de/"], url:"https://valhalla1.openstreetmap.de/route", gap:1100, most:10 };
const LIVE = /(^|\.)temprunture\.com$/.test(globalThis.location?.hostname || "");
let service = STADIA, last = 0;
const answers = new Map(); // the last few, so nothing is asked twice
export const pathsBy = () => service.by; // who to credit
const METER = 1 / 1609.34;

async function ask(body) {
  const key = JSON.stringify(body);
  if (answers.has(key)) return answers.get(key);
  const from = service, wait = last + from.gap - Date.now(); last = Math.max(Date.now(), last + from.gap);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  let res, data;
  try {
    res = await fetch(from.url, { method:"POST", body:key, signal:AbortSignal.timeout(8000), ...(from === STADIA && { headers:{ "Content-Type":"application/json" } }) });
    data = await res.json().catch(() => null);
  } catch (err) { if (from === FREE || LIVE) throw err; }
  if (from === STADIA && !LIVE && (!res || [401, 403, 429].includes(res.status) || res.status >= 500)) { service = FREE; return ask(body); } // not signed up yet, or no answer
  if (!res.ok || !data) throw new Error(data?.error || `Error ${res.status}`);
  answers.set(key, data); if (answers.size > 30) answers.delete(answers.keys().next().value);
  return data;
}
const water = step => step?.type === 28 || step?.ferry; // a ferry line isn't a place to run

// Out and straight back again along the same path, like a wrong turn into a side street
export function withoutSpurs(path, longest = 0.12) {
  const out = [...path];
  for (let i = 1; i < out.length - 1; i++) {
    let k = 0, d = 0;
    while (i - k - 1 >= 0 && i + k + 1 < out.length && miles(out[i - k - 1], out[i + k + 1]) < 0.003) { d += miles(out[i - k], out[i - k - 1]); k++; }
    if (k && d <= longest && i - k > 0 && i + k < out.length - 1) { out.splice(i - k + 1, 2 * k); i = Math.max(0, i - k - 1); }
  }
  return out;
}

// Miles from a point to the nearest spot on a line
function away([lat, lon], line) {
  const k = Math.cos(lat * Math.PI / 180) * 69.09, flat = ([a, b]) => [(b - lon) * k, (a - lat) * 69.09];
  return line.slice(1).reduce((least, q, i) => {
    const [ax, ay] = flat(line[i]), [bx, by] = flat(q), dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    return Math.min(least, Math.hypot(ax + f * dx, ay + f * dy));
  }, Infinity);
}

// The places that give a drawing its shape: its corners, leaving out bends smaller than wobble, and a few between them if they're far apart
export function keyPoints(line, wobble, apart = 2.4) {
  const pick = part => { // the point furthest off the straight line between the ends, again and again
    const round = miles(part[0], part.at(-1)) < wobble; let most = 0, at = 0;
    for (let i = 1; i < part.length - 1; i++) { const d = round ? miles(part[0], part[i]) : away(part[i], [part[0], part.at(-1)]); if (d > most) { most = d; at = i; } }
    return most > wobble ? [...pick(part.slice(0, at + 1)).slice(0, -1), ...pick(part.slice(at))] : [part[0], part.at(-1)];
  };
  const far = Math.max(wobble * 2, Math.min(apart, lengthOf(line) / 2.2)), out = [];
  let from = 0;
  for (const p of pick(line)) {
    const to = line.indexOf(p, from), part = line.slice(from, to + 1), long = lengthOf(part), extra = Math.ceil(long / far - 0.25) - 1;
    let done = 0, n = 1;
    for (let i = 1; i < part.length && n <= extra; i++) { done += miles(part[i - 1], part[i]); if (done >= long * n / (extra + 1)) { out.push(part[i]); n++; } }
    out.push(p); from = to;
  }
  return out;
}

// How well a route fits the drawing, lower is better: how far it strays from it, how much it twists and turns, and how much longer it is
function misfit(path, drawn) {
  const steps = piecesOf(path), turns = steps.reduce((n, s, i) => i ? n + Math.abs((s.facing - steps[i - 1].facing + 540) % 360 - 180) : 0, 0);
  const every = Math.ceil(steps.length / 80);
  const off = steps.filter((_, i) => i % every === 0).map(s => away(s.to, drawn)), missed = drawn.map(p => away(p, path)), mean = a => a.reduce((n, d) => n + d, 0) / a.length;
  return (mean(off) + mean(missed)) / 2 / METER + 0.2 * turns / lengthOf(path) + 300 * Math.max(0, lengthOf(path) / lengthOf(drawn) - 1.05);
}

// A name from the street or path most of the route is on, leaving out highway numbers
export function nameOf(steps, loop) {
  const long = {};
  for (const { street_names, length } of steps) { const name = street_names?.find(n => !/^[A-Z]{1,3}[ -]?\d/.test(n)); if (name) long[name] = (long[name] || 0) + length; }
  const [name] = Object.entries(long).sort((a, b) => b[1] - a[1])[0] || [];
  return name ? name + (loop && !/loop|track/i.test(name) ? " loop" : "") : null;
}

/* The best guess at the route a drawing means, as { path, name, good, wet }, or null if there's nothing like it nearby.
   lines: [{ path, pixel }], one for each time the finger was down. pixel is how many miles one dot on the screen covered:
   drawn from far out, a line is rougher, so there's more room to look around. home: the point it comes back to, for a loop. joined: it carries on from a route already found.
   paths: below 1 to prefer paths over streets. quick: one request only, good says if that was enough, and wet if part of the drawing is out in the water. score: how far off the drawing it is, lower is better */
export async function guessRoute(lines, { home = null, joined = false, paths = 1, quick = false } = {}) {
  const drawn = lines.flatMap(l => l.path), long = lengthOf(drawn);
  let best = null;
  const stopsFor = loose => {
    const stops = lines.flatMap(({ path, pixel }, i) => { // how far a hand strays: about 25 dots
      const near = Math.max(35, Math.min(190, pixel / METER * 25 * loose));
      return keyPoints(path, Math.max(0.03, pixel * 32 * loose), 2.4 * loose).slice(i ? 1 : 0).map(p => ({ p, near }));
    });
    if (home) stops[stops.length - 1] = { ...stops.at(-1), p:home };
    return stops;
  };
  // One guess through these places. Says if it fits well, and which places have a street or path near them (the others are out in the water)
  const guess = async stops => {
    const land = stops.map(() => true), most = service.most; let path = [], steps = [], ferry = false;
    for (let at = 0; at < stops.length - 1; at += most - 1) { // a very long route takes more than one request, each starting where the last one ended
      const some = stops.slice(at, at + most), end = i => !i || i === some.length - 1;
      const { trip } = await ask({ costing:"pedestrian", directions_type:"maneuvers",
        // It counts turns as extra walking, so it stays on one street or path where it can. Runners can go either way on a one-way street
        costing_options:{ pedestrian:{ maneuver_penalty:60, walkway_factor:paths, alley_factor:5, driveway_factor:8, step_penalty:60, use_ferry:0, ignore_oneways:true } },
        locations:some.map(({ p, near }, i) => { const [lat, lon] = !i && path.length ? path.at(-1) : p; return { lat, lon, type:"break", radius:end(i) ? (home || path.length || (joined && !i) ? 0 : Math.round(near * 0.4)) : Math.round(near), rank_candidates:false }; }) });
      trip.legs.forEach((leg, i) => { // each part of the answer ends at the spot it found for that place
        const line = decode(leg.shape), k = at + i + 1, moves = leg.maneuvers || [];
        if (k < stops.length - 1 && (water(moves.at(-2)) || miles(stops[k].p, line.at(-1)) / METER > stops[k].near + 5)) land[k] = false;
        if (k > 1 && water(moves[0])) land[k - 1] = false;
        path.push(...line.slice(path.length ? 1 : 0)); steps.push(...moves);
      });
      ferry ||= !!trip.summary?.has_ferry;
    }
    const room = Math.max(...stops.map(s => s.near)), dry = stops.filter((_, i) => land[i]);
    path = withoutSpurs(path, Math.max(0.12, Math.min(room * 4 * METER, long * 0.15))); // such as out along a pier and back
    const length = lengthOf(path), score = misfit(path, drawn);
    if (ferry || length < long * 0.65 || length > long * 1.5 + 0.15 || miles(path[0], drawn[0]) > 0.3 || miles(path.at(-1), home || drawn.at(-1)) > 0.3) return { dry };
    if (!best || score < best.score) best = { path, score, name:nameOf(steps, !!home && !joined), good:score < room * 0.6 + 40, wet:dry.length < stops.length };
    return { dry, good:score < room * 0.6 + 40 };
  };
  for (const loose of quick ? [1] : [1, 0.6]) { // if the first guess strays, follow the drawing more closely
    try {
      const stops = stopsFor(loose), { good, dry } = await guess(stops);
      if (good || (!quick && dry.length < stops.length && (await guess(dry)).good)) break; // again without the places in the water
    } catch (err) { console.warn("Guessing the route didn't work:", err.message); if (/time|fetch|429|abort/i.test(err.message)) break; }
  }
  return best;
}
