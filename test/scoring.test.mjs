import test from "node:test";
import { compassWord, getDirection } from "../src/run.js";
import assert from "node:assert/strict";
import { WEIGHTS, scoreConditions, pickWindow, pairFor } from "../src/scoring.js";
import { feelsLike, hoursFromTomorrowIo, hoursFromOpenMeteo } from "../src/forecast.js";

const nice = { t:60, feels:60, dew:45, h:50, p:0, rainRate:0, w:4, gust:6, wd:270, u:1, aqi:30 };
const day = (change = () => ({})) => Array.from({ length:24 }, (_, hr) => ({ hr, ...nice, ...change(hr) }));
const score = change => Math.round(scoreConditions({ ...nice, ...change }).score);

test("weights add up to 100%", () => {
  assert.equal(Math.round(Object.values(WEIGHTS).reduce((a, b) => a + b) * 1000), 1000);
});

test("one bad factor drags the whole score down", () => {
  assert.ok(score({}) >= 95);
  assert.ok(score({ p:100, rainRate:0.15 }) < 45, "steady rain is a skip");
  assert.ok(score({ p:90, rainRate:0.01 }) >= 45 && score({ p:90, rainRate:0.01 }) < 65, "drizzle is fair, not good");
  assert.ok(score({ w:25, gust:38 }) < 45, "very windy is a skip");
  assert.ok(score({ feels:20 }) < 45, "20F is a skip");
  assert.ok(score({ feels:40 }) >= 70 && score({ feels:40 }) <= 72, "a calm, dry 40F tops out just over 70");
  assert.ok(score({ feels:30 }) >= 45 && score({ feels:30 }) < 65, "a calm, dry 30F is fair at best");
  assert.ok(score({ feels:feelsLike(40, 14), w:14, gust:24 }) < 60, "40F with a 14 mph wind still scores low");
  assert.ok(score({ feels:40, p:100, rainRate:0.15 }) < 45, "a wet 40F is still a skip");
  assert.ok(score({ gust:28 }) < score({ gust:12 }), "gusts count");
});

test("deal-breakers cap the score", () => {
  assert.ok(score({ storm:true }) <= 20);
  assert.ok(score({ ice:true }) <= 20);
  assert.ok(score({ aqi:170 }) <= 30);
});

test("Josh's case: 1pm is better than 2pm, so 1pm is picked", () => {
  const { best } = pickWindow(day(hr => hr < 13 ? { w:18, gust:28 } : hr > 15 ? { p:70, rainRate:0.05 } : {}), { now:9 });
  assert.equal(best.start, 13);
});

test("no other start time ever beats the one shown, at any time of day", () => {
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 300; run++) {
    const list = day(() => { const w = rand()*20, feels = 25+rand()*65; return { p:rand()*100, rainRate:rand()*0.1, w, gust:w*(1+rand()), feels, t:feels, dew:feels-rand()*30, u:rand()*8, aqi:rand()*180, storm:rand()<0.05 }; });
    for (const now of [null, 0, 6.2, 12.98, 13.02, 17.5, 20.9, 21, 21.01, 23.9]) {
      const { best, top, windows } = pickWindow(list, { now });
      for (const w of windows) {
        assert.ok(w.raw <= top.raw + 1e-9);
        assert.ok(w.start >= 5 && w.end <= 23 && (now === null || w.start >= now));
        assert.ok(Number.isFinite(w.score) && w.score >= 0 && w.score <= 100);
      }
      if (now > 21) assert.equal(best, null);
      if (best) assert.equal(best, top);
    }
  }
});

test("Today can start in the current hour, on the next quarter hour", () => {
  assert.equal(pickWindow(day(), { now:13 + 5/60 }).best.start, 13.25);
  assert.equal(pickWindow(day(), { now:13 }).best.start, 13);
});

test("a window that touches a storm is not picked", () => {
  const { best } = pickWindow(day(hr => hr === 15 ? { storm:true } : hr < 12 ? { w:12, gust:16 } : {}), { now:12 });
  assert.ok(best.start > 15 || best.end <= 14, `picked ${best.start}`);
});

test("daylight only stays between sunrise and sunset", () => {
  const { windows } = pickWindow(day(), { daylightOnly:true, sunTimes:{ sunrise:7.3, sunset:16.6 } });
  assert.equal(windows[0].start, 7.5);
  assert.equal(windows.at(-1).end, 16.5);
});

test("missing data never becomes NaN or a guess", () => {
  const { best } = pickWindow(day(() => ({ aqi:null, dew:null, gust:null, u:null, rainRate:null })));
  assert.ok(Number.isFinite(best.score));
  assert.equal(best.aqi, null);
  const gap = day().filter(h => h.hr !== 10);
  assert.ok(pickWindow(gap).windows.every(w => w.end < 10 || w.start > 10));
});

test("wind from 350 and 10 degrees averages to north, not south", () => {
  const { best } = pickWindow(day(hr => ({ wd:hr % 2 ? 350 : 10 })));
  assert.ok(best.wd < 15 || best.wd > 345, `got ${best.wd}`);
});

test("feels-like has no sudden jumps", () => {
  assert.equal(Math.round(feelsLike(30, 10)), 21); // matches the National Weather Service chart
  for (const wind of [0, 5, 14, 25]) for (let t = 0; t < 70; t += 0.5)
    assert.ok(feelsLike(t + 0.5, wind) - feelsLike(t, wind) < 1.5, `${t}F at ${wind} mph`);
});

test("Tomorrow.io hours", () => {
  const at = (hour, values) => ({ time:new Date(2027, 0, 5, hour).toISOString(), values });
  const base = { temperature:38, temperatureApparent:31, dewPoint:20, humidity:50, precipitationProbability:5, rainIntensity:0, windSpeed:9, windGust:18, windDirection:300, uvIndex:1, weatherCode:1000 };
  const hours = hoursFromTomorrowIo({ timelines:{ hourly:[at(9, base), at(10, { ...base, weatherCode:8000 }), at(11, { ...base, weatherCode:6001 }), at(12, { ...base, temperature:undefined, temperatureApparent:undefined })] } });
  assert.deepEqual(hours.map(h => h.hr), [9, 10, 11]); // the hour with no temperature is dropped
  assert.equal(Math.round(hours[0].feels), 32);
  assert.deepEqual(hours.map(h => [h.storm, h.ice]), [[false, false], [true, false], [false, true]]);
});

test("Open-Meteo rain is read from the hour it falls in", () => {
  const n = 4, fill = v => Array(n).fill(v);
  const hours = hoursFromOpenMeteo({ hourly:{ time:[13,14,15,16].map(h => new Date(2027, 0, 5, h) / 1000), temperature_2m:fill(50), apparent_temperature:fill(46), dew_point_2m:fill(30), wind_speed_10m:fill(5), wind_gusts_10m:fill(9), wind_direction_10m:fill(200), uv_index:fill(1), precipitation_probability:[0,0,80,0], precipitation:[0,0,.05,0], weather_code:[1,1,61,1] } });
  assert.deepEqual(hours.map(h => [h.hr, h.p]), [[13,0],[14,80],[15,0]]); // the 3pm entry covers 2 to 3pm
});

test("a forecast with no wind direction gives none, not north", () => {
  assert.equal(pickWindow(day(() => ({ wd:null }))).best.wd, null);
  assert.equal(getDirection(null, 12).headline, "Start into the wind");
  assert.equal(getDirection(270, 12).headline, "Head west first");
  assert.equal(compassWord(303), "northwest");
});

test("the chart groups the two hours the best window covers most", () => {
  const hours = [60, 70, 80, 90, 85].map((score, i) => ({ hr:12 + i, score }));
  assert.equal(pairFor(hours, { start:13, end:15 }), 13);
  assert.equal(pairFor(hours, { start:13.25, end:15.25 }), 13);
  assert.equal(pairFor(hours, { start:13.75, end:15.75 }), 14);
  assert.equal(pairFor(hours, { start:13.5, end:15.5 }), 14); // a tie: 2 and 3 score higher than 1 and 2
  assert.equal(pairFor(hours, { start:14.75, end:16.75 }), 15);
  assert.equal(pairFor(hours.slice(0, 2), { start:12.75, end:14.75 }), 12); // the later pair isn't on the chart
  assert.equal(pairFor(hours, null), null);
});
