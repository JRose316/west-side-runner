// How tempRUNture turns a forecast into a score and picks the best 2-hour window.
// No page code in here, so it can be tested on its own: npm test

// ─── Weights: how much each factor matters. They add up to 1 (100%). ──────────
export const WEIGHTS = { precipitation:0.35, wind:0.30, temperature:0.20, dewPoint:0.07, aqi:0.05, uv:0.03 };

export const FIRST_HOUR = 5;     // windows start at 5am or later
export const LAST_HOUR  = 23;    // and end by 11pm
export const WINDOW_HOURS = 2;
export const STEP = 0.25;        // try a start time every 15 minutes
const MIN_WORTH_RUNNING = 35;    // below this, suggest a rest day instead

// ─── Each factor's own 0-100 score ─────────────────────────────────────────────
// A curve is a list of [value, score] points with straight lines between them.
const curve = points => v => {
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i-1], [x2, y2] = points[i];
    if (v <= x2) return y1 + (y2 - y1) * (v - x1) / (x2 - x1);
  }
  return points[points.length-1][1];
};

const rainCurve = curve([[0,100],[10,95],[20,82],[30,68],[50,40],[70,20],[100,5]]);           // % chance
const windCurve = curve([[5,100],[8,92],[12,75],[16,52],[20,30],[25,12],[30,0]]);             // mph, gusts included
const tempCurve = curve([[20,0],[25,5],[30,13],[35,29],[40,43.75],[45,67],[50,86],[55,100],[70,100],[75,82],[80,58],[85,35],[90,15],[95,0]]); // feels-like °F
const dewCurve  = curve([[55,100],[60,82],[65,58],[70,32],[75,10],[78,0]]);                   // °F
const aqiCurve  = curve([[50,100],[100,75],[150,40],[200,10],[250,0]]);                       // US air quality index
const uvCurve   = curve([[0,100],[11,0]]);

// Whether it rains matters most. How hard only softens it: drizzle costs 3/4 of what real rain does.
function rainScore(chance, inchesPerHour, snow) {
  const cost = 100 - rainCurve(chance);
  if (snow || !Number.isFinite(inchesPerHour)) return 100 - cost;
  const heaviness = Math.min(1, Math.max(0, (inchesPerHour - 0.01) / 0.09)); // 0 = drizzle, 1 = 0.1 in/hr or more
  return 100 - cost * (0.75 + 0.25 * heaviness);
}

// Gusts count for part of the gap above the average wind.
export const effectiveWind = (wind, gust) => wind + 0.35 * Math.max(0, (Number.isFinite(gust) ? gust : wind) - wind);

// ─── Deal-breakers: these cap the score however good everything else is ────────
export const DEAL_BREAKERS = {
  storm: { cap:20, label:"Thunderstorm risk" },
  ice:   { cap:20, label:"Freezing rain or ice" },
  air:   { cap:30, label:"Unhealthy air" },
};
function dealBreakersFor(h) {
  const found = [];
  if (h.storm) found.push("storm");
  if (h.ice) found.push("ice");
  if (Number.isFinite(h.aqi) && h.aqi > 150) found.push("air");
  return found;
}

// If rain, wind or temperature is bad, the other factors can't hide it:
// a factor scoring 60 holds the total to 83, 40 to 67, 20 to 51 and 0 to 35.
const holdDown = factorScore => 35 + 0.8 * factorScore;

export function scoreConditions(h) {
  const bd = {
    precipitation: rainScore(h.p, h.rainRate, h.snow),
    wind:          windCurve(effectiveWind(h.w, h.gust)),
    temperature:   tempCurve(h.feels),
    dewPoint:      Number.isFinite(h.dew) ? dewCurve(h.dew) : null,
    aqi:           Number.isFinite(h.aqi) ? aqiCurve(h.aqi) : null,
    uv:            Number.isFinite(h.u)   ? uvCurve(h.u)    : null,
  };
  // A factor with no data is left out rather than guessed.
  let sum = 0, weight = 0;
  for (const key in WEIGHTS) if (bd[key] !== null) { sum += bd[key] * WEIGHTS[key]; weight += WEIGHTS[key]; }
  const dealBreakers = dealBreakersFor(h);
  const score = Math.min(
    sum / weight,
    holdDown(bd.precipitation), holdDown(bd.wind), holdDown(bd.temperature),
    ...dealBreakers.map(d => DEAL_BREAKERS[d].cap),
  );
  return { score, bd, dealBreakers };
}

// ─── Conditions between two hourly forecasts ───────────────────────────────────
const NUMERIC = ["t","feels","p","rainRate","w","gust","dew","h","u","aqi","cloud"];

function averageDirection(items) { // compass degrees wrap around, so 350° and 10° average to 0°, not 180°
  let x = 0, y = 0;
  for (const { wd, w } of items) {
    if (!Number.isFinite(wd)) continue;
    const a = wd * Math.PI / 180, strength = Math.max(w, 0.1);
    x += Math.cos(a) * strength; y += Math.sin(a) * strength;
  }
  if (!items.some(i => Number.isFinite(i.wd))) return null; // no direction in the forecast: say nothing instead of "north"
  return Math.round(Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export function conditionsAt(byHour, time) {
  const h1 = Math.floor(time), f = time - h1, a = byHour.get(h1);
  if (f === 0) return a || null;
  const b = byHour.get(h1 + 1);
  if (!a || !b) return null;
  const mix = {};
  for (const k of NUMERIC) mix[k] = Number.isFinite(a[k]) && Number.isFinite(b[k]) ? a[k] + (b[k] - a[k]) * f : null;
  mix.wd = averageDirection([{ wd:a.wd, w:a.w*(1-f) }, { wd:b.wd, w:b.w*f }]);
  mix.storm = a.storm || b.storm; mix.ice = a.ice || b.ice; mix.snow = a.snow || b.snow;
  return mix;
}

// ─── Score one 2-hour window ───────────────────────────────────────────────────
// Looks at conditions every 15 minutes from start to finish. The worst moment gets extra say,
// so one great hour can't cover for one awful hour.
export function scoreWindow(byHour, start) {
  const samples = [];
  for (let i = 0; i <= WINDOW_HOURS / STEP; i++) {
    const c = conditionsAt(byHour, start + i * STEP);
    if (!c) return null;
    samples.push({ ...c, ...scoreConditions(c) });
  }
  const n = samples.length - 1;
  const mean = get => {
    let sum = 0, weight = 0;
    samples.forEach((s, i) => {
      const v = get(s), k = i === 0 || i === n ? 0.5 : 1; // the two ends count half, as each covers half as much time
      if (Number.isFinite(v)) { sum += v * k; weight += k; }
    });
    return weight ? sum / weight : null;
  };
  const max = key => { const v = samples.map(s => s[key]).filter(Number.isFinite); return v.length ? Math.max(...v) : null; };
  const dealBreakers = Object.keys(DEAL_BREAKERS).filter(d => samples.some(s => s.dealBreakers.includes(d)));
  const raw = Math.min(
    0.75 * mean(s => s.score) + 0.25 * Math.min(...samples.map(s => s.score)),
    ...dealBreakers.map(d => DEAL_BREAKERS[d].cap),
  );
  const round = v => v === null ? null : Math.round(v);
  const bd = {};
  for (const key in WEIGHTS) bd[key] = round(mean(s => s.bd[key]));
  return {
    start, end: start + WINDOW_HOURS, raw, score: Math.round(raw), dealBreakers, bd,
    // What the page shows for the window: averages, but the highest rain chance and gust.
    t: round(mean(s => s.t)), feels: round(mean(s => s.feels)), dew: round(mean(s => s.dew)), h: round(mean(s => s.h)),
    p: round(max("p")), rainRate: max("rainRate"), w: round(mean(s => s.w)), gust: round(max("gust")),
    u: Math.round((max("u") ?? 0) * 10) / 10, aqi: round(max("aqi")), snow: samples.some(s => s.snow),
    wd: averageDirection(samples),
  };
}

// ─── Pick the best window of the day ───────────────────────────────────────────
// now: the time right now as a decimal hour (13.5 = 1:30pm) for Today, or null for Tomorrow.
export function pickWindow(hourList, { now = null, sunTimes = null, daylightOnly = false } = {}) {
  const hours = hourList.map(h => {
    const { score, bd, dealBreakers } = scoreConditions(h), rounded = {};
    for (const k in bd) rounded[k] = bd[k] === null ? null : Math.round(bd[k]);
    const shown = Object.fromEntries(["t","feels","p","w","gust","dew"].map(k => [k, Number.isFinite(h[k]) ? Math.round(h[k]) : null]));
    return { ...h, ...shown, score: Math.round(score), bd: rounded, dealBreakers };
  });
  const byHour = new Map(hourList.map(h => [h.hr, h]));
  const earliest = Math.max(FIRST_HOUR, now === null ? 0 : Math.ceil(now / STEP) * STEP);
  const windows = [];
  for (let start = earliest; start + WINDOW_HOURS <= LAST_HOUR; start += STEP) {
    if (daylightOnly && sunTimes && (start < sunTimes.sunrise || start + WINDOW_HOURS > sunTimes.sunset)) continue;
    const w = scoreWindow(byHour, start);
    if (w) windows.push(w);
  }
  // Highest score wins, compared before rounding. An exact tie goes to the earlier start.
  const top = windows.reduce((a, b) => !a || b.raw > a.raw + 1e-9 ? b : a, null);
  return { hours, windows, top, best: top && top.score >= MIN_WORTH_RUNNING ? top : null };
}

// The two hours to group on the chart: the pair the best window covers most. It returns the first one.
// A window like 2:30 to 4:30 covers 2 and 3 as much as 3 and 4, so then the pair with the higher scores wins.
export function pairFor(hours, best) {
  if (!best) return null;
  const at = new Map(hours.map(h => [h.hr, h.score])), low = Math.floor(best.start), late = best.start - low;
  const sum = hr => at.has(hr) && at.has(hr + 1) ? at.get(hr) + at.get(hr + 1) : -1;
  const [first, other] = late > 0.5 || (late === 0.5 && sum(low + 1) > sum(low)) ? [low + 1, low] : [low, low + 1];
  return sum(first) >= 0 ? first : sum(other) >= 0 ? other : null;
}
