import test from "node:test";
import assert from "node:assert/strict";
import { pickWindow } from "../src/scoring.js";
import { getNow, getWhyExplainer, isTodayOver } from "../src/run.js";

const NY = { lat:40.794, lon:-73.9916, tz:"America/New_York" }, sun = { sunrise:7.3, sunset:16.6 };
// Good weather all day, except the hours you name
const day = (temps = {}) => Array.from({ length:24 }, (_, hr) => ({ hr, t:60, feels:temps[hr] ?? 60, dew:45, h:50, p:0, rainRate:0, w:4, gust:5, wd:0, u:0, aqi:30 }));
const nowAt = (hours, now, options = {}) => { const { windows, best } = pickWindow(hours, { now, sunTimes:sun, ...options }); return { going:getNow(windows, best, now), best }; };

test("going now is compared with the best time left", () => {
  const cold = Object.fromEntries([8, 9, 10, 11, 12].map(h => [h, 30]));
  const { going, best } = nowAt(day(cold), 9);
  assert.ok(best.score - going.score >= 10);
  assert.equal(going.headline, "Worth the wait");
  assert.equal(going.detail, `Waiting adds ${best.score - going.score} points.`);
});

test("when now is the best time, it says so", () => {
  const { going, best } = nowAt(day(), 13.1); // the next quarter hour is 1:15
  assert.equal(best.start, 13.25);
  assert.equal(going.score, best.score);
  assert.ok(going.isBest);
});

test("the words fit the gap, and the gap is the difference between the two scores you see", () => {
  const say = (now, best) => getNow([{ start:9, score:now }, { start:12, score:best }], { start:12, score:best }, 9);
  assert.deepEqual([say(64, 64), say(63, 64), say(61, 64), say(58, 64), say(40, 64)].map(x => `${x.headline}: ${x.detail}`), [
    "Or go now: It's just as good.", "Or go now: Almost as good. Waiting adds 1 point.", "Or go now: Almost as good. Waiting adds 3 points.", "Better if you wait: Waiting adds 6 points.", "Worth the wait: Waiting adds 24 points."]);
});

test("nothing about now for Tomorrow, before 5 AM, after 9 PM, or in the dark with daylight runs on", () => {
  assert.equal(nowAt(day(), null).going, null);
  assert.equal(nowAt(day(), 3).going, null);
  assert.equal(nowAt(day(), 21.5).going, null);
  assert.equal(nowAt(day(), 6, { daylightOnly:true }).going, null);
  assert.ok(nowAt(day(), 9, { daylightOnly:true }).going);
});

test("today is over when no window is left, on the place's own clock", () => {
  const forecast = { today:{ hours:day(), sunTimes:sun }, tz:NY.tz }, at = t => new Date(`2026-12-30T${t}:00-05:00`);
  assert.equal(isTodayOver(forecast, false, at("05:00")), false);
  assert.equal(isTodayOver(forecast, false, at("21:00")), false);
  assert.equal(isTodayOver(forecast, false, at("21:01")), true);
  assert.equal(isTodayOver(forecast, true, at("15:30")), true);
  assert.equal(isTodayOver({ ...forecast, tz:"America/Los_Angeles" }, false, at("21:30")), false);
  const icy = { today:{ hours:day(Object.fromEntries(Array.from({ length:24 }, (_, h) => [h, 5]))), sunTimes:sun }, tz:NY.tz };
  assert.equal(isTodayOver(icy, false, at("12:00")), false); // a rest day still shows Today
});

test("why this time uses the temperature unit from Settings", () => {
  const h = { p:0, w:4, gust:5, u:5, aqi:80 };
  for (const [feels, c] of [[41, "5°C"], [50, "10°C"], [59, "15°C"], [77, "25°C"], [86, "30°C"], [32, "0°C"]]) {
    const inC = getWhyExplainer({ ...h, feels }, { score:70 }, "C"), inF = getWhyExplainer({ ...h, feels }, { score:70 }, "F");
    assert.ok(!inC.includes("°F"), inC); assert.ok(!inF.includes("°C"), inF);
    if (/°/.test(inF)) { assert.ok(inC.includes(c), inC); assert.ok(inF.includes(`${feels}°F`), inF); }
  }
});
