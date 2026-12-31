// Turns a rough drawing into the route it most likely means, for the route trial. The drawing is only a hint:
// a wobble into the river lands back on the riverside path, and a rough box round a park becomes the streets around it.
// It uses the free Valhalla server run for OpenStreetMap by FOSSGIS. That server is for trying things out, not for
// a public app (one request a second, no promises), so a launch needs a paid-for or larger service such as Mapbox.

import { lengthOf, miles, piecesOf } from "./route.js";

const SERVER = "https://valhalla1.openstreetmap.de", MOST = 10; // places it takes in one request
const METER = 1 / 1609.34;
let last = 0;

async function ask(what, body) {
  const wait = last + 1100 - Date.now(); last = Math.max(Date.now(), last + 1100);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  const res = await fetch(`${SERVER}/${what}`, { method:"POST", body:JSON.stringify(body), signal:AbortSignal.timeout(8000) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}
const lineOf = data => data.trip.legs.flatMap((leg, i) => decode(leg.shape).slice(i ? 1 : 0));

// Leave out the places with no street or path near them, such as out in a river (a ferry line there does not count). The ends always stay
async function onLand(stops) {
  const found = await ask("locate", { costing:"pedestrian", verbose:true, locations:stops.map(({ p }) => ({ lat:p[0], lon:p[1] })) });
  return stops.filter(({ p, near }, i) => !i || i === stops.length - 1 || found[i]?.edges?.some(e => e.edge?.classification?.use !== "ferry" && miles(p, [e.correlated_lat, e.correlated_lon]) / METER < near));
}

// Google's "encoded polyline" format, with 6 decimals
export function decode(text) {
  const points = []; let i = 0, lat = 0, lon = 0;
  const number = () => { let shift = 0, value = 0, byte; do { byte = text.charCodeAt(i++) - 63; value |= (byte & 31) << shift; shift += 5; } while (byte >= 32); return value & 1 ? ~(value >> 1) : value >> 1; };
  while (i < text.length) { lat += number(); lon += number(); points.push([lat / 1e6, lon / 1e6]); }
  return points;
}

export function encode(points) {
  let text = "", lat = 0, lon = 0;
  const add = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { text += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } text += String.fromCharCode(v + 63); };
  for (const [a, b] of points) { const y = Math.round(a * 1e6), x = Math.round(b * 1e6); add(y - lat); add(x - lon); lat = y; lon = x; }
  return text;
}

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

/* The best guess at the route a drawing means, as { path, name }, or null if there's nothing like it nearby.
   lines: [{ path, pixel }], one for each time the finger was down. pixel is how many miles one dot on the screen covered:
   drawn from far out, a line is rougher, so there's more room to look around. home: the point it comes back to, for a loop. joined: it carries on from a route already found.
   paths: below 1 to prefer paths over streets. quick: one try only. score: how far off the drawing it is, lower is better */
export async function guessRoute(lines, { home = null, joined = false, paths = 1, quick = false } = {}) {
  const drawn = lines.flatMap(l => l.path), long = lengthOf(drawn);
  let best = null;
  for (const [loose, check] of quick ? [[1, false]] : [[1, false], [1, true], [0.6, true]]) { // if the first guess strays, leave out places in the water, then follow the drawing more closely
    try {
      let stops = lines.flatMap(({ path, pixel }, i) => { // how far a hand strays: about 25 dots
        const near = Math.max(35, Math.min(190, pixel / METER * 25 * loose));
        return keyPoints(path, Math.max(0.03, pixel * 32 * loose), 2.4 * loose).slice(i ? 1 : 0).map(p => ({ p, near }));
      });
      if (home) stops[stops.length - 1] = { ...stops.at(-1), p:home };
      if (check) { const all = stops.length; stops = await onLand(stops); if (loose === 1 && stops.length === all) continue; }
      let path = [], steps = [];
      for (let at = 0; at < stops.length - 1; at += MOST - 1) { // long routes take more than one request, each starting where the last one ended
        const some = stops.slice(at, at + MOST), end = i => !i || i === some.length - 1;
        const data = await ask("route", { costing:"pedestrian", directions_type:"maneuvers",
          // It counts turns as extra walking, so it stays on one street or path where it can. Runners can go either way on a one-way street
          costing_options:{ pedestrian:{ maneuver_penalty:60, walkway_factor:paths, alley_factor:5, driveway_factor:8, step_penalty:60, use_ferry:0, ignore_oneways:true } },
          locations:some.map(({ p, near }, i) => { const [lat, lon] = !i && path.length ? path.at(-1) : p; return { lat, lon, type:end(i) ? "break" : "via", radius:end(i) ? (home || path.length || (joined && !i) ? 0 : Math.round(near * 0.4)) : Math.round(near), rank_candidates:false }; }) }), found = lineOf(data);
        if (data.trip.summary?.has_ferry) throw new Error("it took a ferry");
        steps.push(...data.trip.legs.flatMap(l => l.maneuvers || []));
        path = [...path, ...found.slice(path.length ? 1 : 0)];
      }
      const room = Math.max(...stops.map(s => s.near));
      path = withoutSpurs(path, Math.max(0.12, Math.min(room * 4 * METER, long * 0.15))); // such as out along a pier and back
      const length = lengthOf(path), score = misfit(path, drawn);
      if (length < long * 0.65 || length > long * 1.5 + 0.15 || miles(path[0], drawn[0]) > 0.3 || miles(path.at(-1), home || drawn.at(-1)) > 0.3) continue;
      if (!best || score < best.score) best = { path, score, name:nameOf(steps, !!home && !joined) };
      if (score < room * 0.6 + 40) break; // a good fit
    } catch (err) { console.warn("Guessing the route didn't work:", err.message); if (/time|fetch|429|abort/i.test(err.message)) break; }
  }
  return best && { path:best.path, name:best.name, score:best.score };
}
