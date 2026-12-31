// The route trial: takes a line drawn on the map and works out the best time to run it, and which way round.
// No page code in here, so it can be tested on its own: npm test
// A point is [latitude, longitude]. Hours are clock hours where the run is: 13.5 is 1:30 PM.

import { FIRST_HOUR, LAST_HOUR, STEP, DEAL_BREAKERS, conditionsAt, scoreConditions } from "./scoring.js";
import { compassWord } from "./run.js";

const RAD = Math.PI / 180, EARTH = 3958.8; // miles
const PIECE = 0.05;       // the route is checked every 0.05 miles
export const LOOP_GAP = 0.12; // a route that ends this close to its start counts as a loop (miles)

// How much the direction you're facing changes the wind. Running straight into it makes it count 30% more, with it
// behind you 30% less, and side-on it counts as it is. Over a loop that roughly evens out, so a route's score
// can be compared with the score on the main page. These are starting guesses, to be tuned after real runs.
const HEADING_EFFECT = 0.3;
const LATE = 0.6;         // wind in your face counts more as you tire: 70% of the effect at the start, 130% at the end
const GLARE_COST = 8;     // points lost while low sun is in your eyes
const GLARE_HEIGHT = 15, GLARE_ANGLE = 40, GLARE_CLOUD = 70; // degrees up, degrees either side, % cloud that hides it

// ─── The shape of the route ────────────────────────────────────────────────────
export function miles([a, b], [c, d]) {
  const h = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function heading([a, b], [c, d]) { // compass degrees you face going from the first point to the second
  const y = Math.sin((d - b) * RAD) * Math.cos(c * RAD);
  const x = Math.cos(a * RAD) * Math.sin(c * RAD) - Math.sin(a * RAD) * Math.cos(c * RAD) * Math.cos((d - b) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}
export const lengthOf = path => path.reduce((sum, p, i) => i ? sum + miles(path[i - 1], p) : 0, 0);
export const isLoop = path => path.length > 2 && lengthOf(path) > 0.3 && miles(path[0], path.at(-1)) <= LOOP_GAP;
// Takes the wobble out of a line drawn with a finger, so it doesn't add distance. The ends stay put.
// every: miles between the points that are kept
export function smooth(drawn, every) {
  const total = lengthOf(drawn), count = Math.max(2, Math.min(400, Math.round(total / every)));
  if (drawn.length < 3 || !(total > 0)) return drawn;
  const even = [drawn[0]]; let next = total / count, done = 0;
  for (let i = 1; i < drawn.length; i++) {
    const a = drawn[i - 1], b = drawn[i], d = miles(a, b);
    for (; even.length < count && next <= done + d; next += total / count) even.push([0, 1].map(k => a[k] + (b[k] - a[k]) * (next - done) / d));
    done += d;
  }
  even.push(drawn.at(-1));
  return even.map((p, i) => { // the average of up to 2 points on each side
    const r = Math.min(2, i, even.length - 1 - i), near = even.slice(i - r, i + r + 1);
    return r ? [0, 1].map(k => near.reduce((n, q) => n + q[k], 0) / near.length) : p;
  });
}
// No more than this many points, evenly picked, with both ends
export const thin = (path, most) => path.length <= most ? path : Array.from({ length:most }, (_, i) => path[Math.round(i * (path.length - 1) / (most - 1))]);
export const thereAndBack = path => [...path, ...path.slice(0, -1).reverse()];

// Clockwise on the map? From the area inside the loop
export function isClockwise(path) {
  const k = Math.cos(path[0][0] * RAD);
  return path.reduce((sum, [lat, lon], i) => { const [lat2, lon2] = path[(i + 1) % path.length]; return sum + (lon2 - lon) * k * (lat2 + lat - 2 * path[0][0]); }, 0) > 0;
}

// Cut the route into short pieces of equal length, each with the way you face on it
export function piecesOf(path) {
  const total = lengthOf(path);
  if (!(total > 0)) return [];
  const wide = miles(...[Math.min, Math.max].map(f => [0, 1].map(k => f(...path.map(p => p[k]))))), piece = Math.max(PIECE / 4, Math.min(PIECE, wide / 8)); // laps of a running track need shorter pieces to stay round
  const count = Math.max(1, Math.round(total / piece)), each = total / count, cuts = [path[0]];
  let next = each, done = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = miles(a, b);
    while (cuts.length < count && next <= done + d + 1e-12) {
      const f = d ? (next - done) / d : 0;
      cuts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); next += each;
    }
    done += d;
  }
  cuts.push(path.at(-1));
  return cuts.slice(1).map((to, i) => ({ from:cuts[i], to, mid:(i + 0.5) * each, length:each, facing:heading(cuts[i], to) }));
}

// ─── The sun ───────────────────────────────────────────────────────────────────
// Where the sun is at one moment: degrees above the horizon, and its compass direction. Good to about a degree.
export function sunAt(date, lat, lon) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * RAD;
  const along = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = 23.439 * RAD;
  const across = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along)), up = Math.asin(Math.sin(tilt) * Math.sin(along));
  const turn = ((18.697374558 + 24.06570982441908 * n) % 24 * 15 + lon) * RAD - across, y = lat * RAD;
  const height = Math.asin(Math.sin(y) * Math.sin(up) + Math.cos(y) * Math.cos(up) * Math.cos(turn));
  const from = Math.atan2(-Math.sin(turn), Math.tan(up) * Math.cos(y) - Math.sin(y) * Math.cos(turn));
  return { height:height / RAD, from:(from / RAD + 360) % 360 };
}
const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

// ─── One run: this route, this way round, starting at this time ────────────────
export function scoreRun(pieces, byHour, start, pace) {
  const total = pieces.reduce((sum, p) => sum + p.length, 0), steps = [];
  for (const piece of pieces) {
    const time = start + piece.mid * pace / 3600, c = conditionsAt(byHour, time);
    if (!c) return null;
    const known = Number.isFinite(c.wd), into = known ? Math.cos((c.wd - piece.facing) * RAD) : 0; // 1 straight into the wind, -1 straight behind
    const tired = 1 - LATE / 2 + LATE * piece.mid / total;
    const k = 1 + HEADING_EFFECT * into * tired;
    const { score, dealBreakers } = scoreConditions({ ...c, w:c.w * k, gust:Number.isFinite(c.gust) ? c.gust * k : c.gust });
    const day = byHour.get(Math.floor(time)), at = day?.date && new Date(day.date.getTime() + (time % 1) * 3600000);
    const sun = at && sunAt(at, ...piece.from);
    const glare = !!sun && sun.height > 0 && sun.height < GLARE_HEIGHT && apart(sun.from, piece.facing) < GLARE_ANGLE && !(c.cloud >= GLARE_CLOUD);
    steps.push({ ...piece, time, c, head:c.w * into, feel:!known || c.w < 5 ? "calm" : into > 0.5 ? "into" : into < -0.5 ? "behind" : "side", glare, dealBreakers, score:score - (glare ? GLARE_COST : 0) });
  }
  // The same idea as the main page: the worst part gets extra say. Here that's the worst fifth of the run.
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length, scores = steps.map(s => s.score);
  const worst = [...scores].sort((a, b) => a - b).slice(0, Math.max(1, Math.ceil(scores.length / 5)));
  const dealBreakers = Object.keys(DEAL_BREAKERS).filter(d => steps.some(s => s.dealBreakers.includes(d)));
  const raw = Math.max(0, Math.min(0.75 * mean(scores) + 0.25 * mean(worst), ...dealBreakers.map(d => DEAL_BREAKERS[d].cap)));
  const far = test => steps.filter(test).reduce((sum, s) => sum + s.length, 0), half = side => steps.filter(s => (s.mid < total / 2) === side);
  const average = (list, get) => { const v = list.map(get).filter(Number.isFinite); return v.length ? mean(v) : null; };
  const most = get => { const v = steps.map(get).filter(Number.isFinite); return v.length ? Math.max(...v) : null; };
  const round = v => v === null ? null : Math.round(v);
  let x = 0, y = 0; steps.forEach(({ c }) => { if (Number.isFinite(c.wd)) { x += Math.cos(c.wd * RAD); y += Math.sin(c.wd * RAD); } });
  return {
    start, end:start + total * pace / 3600, raw, score:Math.round(raw), steps, total, dealBreakers,
    into:far(s => s.feel === "into"), side:far(s => s.feel === "side"), behind:far(s => s.feel === "behind"), glare:far(s => s.glare),
    firstHalf:average(half(true), s => s.head) ?? 0, lastHalf:average(half(false), s => s.head) ?? average(half(true), s => s.head) ?? 0,
    feels:round(average(steps, s => s.c.feels)), t:round(average(steps, s => s.c.t)), dew:round(average(steps, s => s.c.dew)),
    u:round(most(s => s.c.u)), w:round(average(steps, s => s.c.w)), gust:round(most(s => s.c.gust)), p:round(most(s => s.c.p)), snow:steps.some(s => s.c.snow),
    wd:x || y ? Math.round(Math.atan2(y, x) / RAD + 360) % 360 : null,
  };
}

// ─── The best start, trying every 15 minutes and, for a loop, both ways round ──
// now: the time right now as a clock hour for Today, or null for Tomorrow
// loop: can it be run either way round? Not for there and back, which is the same both ways
export function pickRun(path, hours, { pace, now = null, sunTimes = null, daylightOnly = false, loop = isLoop(path) }) {
  const byHour = new Map(hours.map(h => [h.hr, h]));
  const ways = [{ path, turned:false }, ...(loop ? [{ path:[...path].reverse(), turned:true }] : [])].map(w => ({ ...w, pieces:piecesOf(w.path) }));
  if (!ways[0].pieces.length) return { best:null, other:null, loop, runs:[] };
  const long = lengthOf(path) * pace / 3600, runs = [];
  for (let start = Math.max(FIRST_HOUR, now === null ? 0 : Math.ceil(now / STEP) * STEP); start + long <= LAST_HOUR; start += STEP) {
    if (daylightOnly && sunTimes && (start < sunTimes.sunrise || start + long > sunTimes.sunset)) continue;
    for (const { path, pieces, turned } of ways) {
      const run = scoreRun(pieces, byHour, start, pace);
      if (run) runs.push({ ...run, path, turned });
    }
  }
  const best = runs.reduce((a, b) => !a || b.raw > a.raw + 1e-9 ? b : a, null);
  return { best, loop, runs, other:best && loop ? runs.find(r => r.start === best.start && r.turned !== best.turned) || null : null };
}

// ─── Saying it in words ────────────────────────────────────────────────────────
export function directionWords(run, loop) {
  const first = run.steps.filter(s => s.mid <= Math.min(0.25, run.total / 3)); // the way you set off
  let x = 0, y = 0; (first.length ? first : run.steps.slice(0, 1)).forEach(s => { x += Math.cos(s.facing * RAD); y += Math.sin(s.facing * RAD); });
  const facing = Math.round(Math.atan2(y, x) / RAD + 360) % 360, off = compassWord(facing);
  const headline = loop ? `Go ${isClockwise(run.path) ? "clockwise" : "counterclockwise"}, starting ${off}` : `Set off ${off}`;
  const strong = Math.max(2, run.w * 0.25), most = run.w * 0.5, a = run.firstHalf, b = run.lastHalf;
  const from = run.wd === null ? "" : ` from the ${compassWord(run.wd)}`;
  const detail = run.w < 5 ? `The wind is only ${run.w} mph, so direction hardly matters.`
    : a > strong && b < -strong ? `The ${run.w} mph wind${from} is in your face on the first half and behind you on the way home.`
    : a < -strong && b > strong ? `The ${run.w} mph wind${from} is behind you first and in your face on the way home.`
    : a > most && b > most ? `You'd face the ${run.w} mph wind${from} for most of this route.`
    : a < -most && b < -most ? `The ${run.w} mph wind${from} is behind you for most of this route.`
    : `The ${run.w} mph wind${from} mostly comes from the side or keeps changing as you turn.`;
  return { headline, detail, facing };
}
