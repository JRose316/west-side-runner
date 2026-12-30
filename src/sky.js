// What the sky looks like at any hour, worked out from that day's sunrise and sunset.

// Each moment: the sky from top to horizon, the water, and the colors its lane is painted with.
const MOMENTS = {
  night:  { sky:["#070c2c","#101848","#1f2560","#343474"], water:["#2a2f6c","#0b1238"], lane:["#1c2463","#3d3f86"] },
  dawn:   { sky:["#24306f","#6a5aa6","#e08a94","#ffc27a"], water:["#e3937f","#4a4a92"], lane:["#4a4694","#d9657a"] },
  day:    { sky:["#2868cf","#4f93e6","#8fc3f4","#cfe8fb"], water:["#7fb4e4","#3f78c4"], lane:["#2a63c2","#4688dd"] },
  golden: { sky:["#2f6fd0","#7aa6e6","#ff9a55","#ffd27a"], water:["#ffb765","#5b6bb0"], lane:["#4762bb","#d97a45"] },
  sunset: { sky:["#2b2a6b","#8a3f86","#ee6a6c","#ffb45e"], water:["#d9626a","#2a2560"], lane:["#59489b","#e0586a"] },
  dusk:   { sky:["#101640","#2f2b70","#7a4a8c","#c9707c"], water:["#6b4680","#16184a"], lane:["#38347f","#9a4f8c"] },
};
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixColor = (a, b, f) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * f).toString(16).padStart(2, "0")).join(""); };
const mixAll = (a, b, f) => a.map((c, i) => mixColor(c, b[i], f));

export function skyAt(hour, { sunrise, sunset }) {
  const noon = (sunrise + sunset) / 2, morning = Math.min(sunrise + 1.75, noon - 0.5), late = Math.max(sunset - 2.75, noon + 0.5);
  const points = [[sunrise - 1.25, "night"], [sunrise, "dawn"], [morning, "day"], [late, "day"], [sunset - 1.25, "golden"], [sunset - 0.1, "sunset"], [sunset + 0.75, "dusk"], [sunset + 1.75, "night"]];
  let a = points[0], b = points[0];
  if (hour >= points.at(-1)[0]) a = b = points.at(-1);
  else for (let i = 1; i < points.length; i++) if (hour >= points[i - 1][0] && hour < points[i][0]) { a = points[i - 1]; b = points[i]; break; }
  const f = a === b ? 0 : (hour - a[0]) / (b[0] - a[0]), A = MOMENTS[a[1]], B = MOMENTS[b[1]];
  const up = Math.sin(Math.PI * (hour - sunrise) / (sunset - sunrise)); // 0 on the horizon, 1 at midday
  const isDay = hour > sunrise - 0.35 && hour < sunset + 0.35;
  return { sky:mixAll(A.sky, B.sky, f), water:mixAll(A.water, B.water, f), lane:mixAll(A.lane, B.lane, f), isDay, height:isDay ? Math.max(-0.12, up) : 0, dark:hour < sunrise - 0.35 || hour > sunset + 0.35 };
}
