// Turns a line drawn with a finger into real streets and paths, for the route trial.
// It uses the free Valhalla server run for OpenStreetMap by FOSSGIS. That server is for trying things out, not for
// a public app (one request a second, no promises), so a launch needs a paid-for or larger service such as Mapbox.

import { lengthOf, miles } from "./route.js";

const SERVER = "https://valhalla1.openstreetmap.de";
let last = 0;

async function ask(what, body) {
  const wait = last + 1100 - Date.now(); last = Math.max(Date.now(), last + 1100);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  const res = await fetch(`${SERVER}/${what}`, { method:"POST", body:JSON.stringify(body), signal:AbortSignal.timeout(12000) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.trip?.legs?.length) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}

// Google's "encoded polyline" format, with 6 decimals
export function decode(text) {
  const points = []; let i = 0, lat = 0, lon = 0;
  const number = () => { let shift = 0, value = 0, byte; do { byte = text.charCodeAt(i++) - 63; value |= (byte & 31) << shift; shift += 5; } while (byte >= 32); return value & 1 ? ~(value >> 1) : value >> 1; };
  while (i < text.length) { lat += number(); lon += number(); points.push([lat / 1e6, lon / 1e6]); }
  return points;
}
const pathOf = data => data.trip.legs.flatMap((leg, i) => decode(leg.shape).slice(i ? 1 : 0));

// Fewer points, evenly spread. A finger leaves hundreds
export function thin(points, every) {
  const kept = [points[0]];
  for (const p of points) if (miles(kept.at(-1), p) >= every) kept.push(p);
  if (miles(kept.at(-1), points.at(-1)) > every / 3) kept.push(points.at(-1)); else if (kept.length > 1) kept[kept.length - 1] = points.at(-1); else kept.push(points.at(-1));
  return kept;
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

const point = ([lat, lon], type) => ({ lat, lon, type });
// Is it about as long as the drawing, and does it end where the drawing ends?
const sensible = (path, drawn) => { const a = lengthOf(path), b = lengthOf(drawn); return a > b * 0.7 && a < b * 1.5 + 0.1 && miles(path.at(-1), drawn.at(-1)) < 0.15 && miles(path[0], drawn[0]) < 0.15; };

/* The nearest real route to the line. snapped is false when it's only the drawing itself.
   pixel: how many miles one dot on the screen covered. Drawn from far out, a line is rougher, so fewer points are used */
export async function toPaths(drawn, pixel = 0) {
  const long = lengthOf(drawn), walk = { costing:"pedestrian", directions_options:{ units:"miles", directions_type:"none" } };
  // Match the whole line at once. Points further apart smooth out a shaky finger, so try again with fewer if it breaks up.
  // These numbers worked best on shaky lines along the Hudson, Central Park, city blocks and the Chicago lakefront.
  const first = Math.max(0.12, Math.min(0.4, pixel * 18));
  for (const every of [Math.min(first, long / 10), Math.min(first * 2, long / 6)]) {
    try {
      const line = thin(drawn, Math.max(0.015, every, long / 90));
      const data = await ask("trace_route", { ...walk, shape:line.map((p, i) => point(p, i && i < line.length - 1 ? "via" : "break")), shape_match:"map_snap", trace_options:{ search_radius:100, gps_accuracy:50, turn_penalty_factor:200, breakage_distance:3000 } });
      const path = withoutSpurs(pathOf(data));
      if (!data.alternates?.length && sensible(path, drawn)) return { path, snapped:true };
    } catch (err) { console.warn("Matching the line didn't work:", err.message); }
  }
  try { // or walk between points along it. The server takes 10 at most
    const stops = thin(drawn, Math.max(0.1, long / 8));
    const path = withoutSpurs(pathOf(await ask("route", { ...walk, locations:stops.map((p, i) => point(p, i && i < stops.length - 1 ? "through" : "break")) })));
    if (sensible(path, drawn)) return { path, snapped:true };
  } catch (err) { console.warn("Finding paths didn't work:", err.message); }
  return { path:drawn, snapped:false };
}
