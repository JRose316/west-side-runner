// Which weather service is asked, and what happens when one can't answer. No real requests are sent.
process.env.TZ = "America/New_York";
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { fetchLiveWeather } from "../src/forecast.js";
import { pickWindow } from "../src/scoring.js";

const HOUR = 3600;
// What Open-Meteo sends for forecast_days=3: 72 hours from midnight, in unix time, with one fixed clock offset
const meteo = midnight => {
  const n = 72, fill = v => Array(n).fill(v);
  return { hourly:{ time:Array.from({ length:n }, (_, i) => midnight / 1000 + i * HOUR), temperature_2m:fill(60), apparent_temperature:fill(60), dew_point_2m:fill(45), relative_humidity_2m:fill(50), precipitation_probability:fill(0), precipitation:fill(0), weather_code:fill(1), wind_speed_10m:fill(5), wind_gusts_10m:fill(8), wind_direction_10m:fill(200), uv_index:fill(1) } };
};
const tomorrowIo = from => ({ timelines:{ hourly:Array.from({ length:60 }, (_, i) => ({ time:new Date(+from + i * HOUR * 1000).toISOString(), values:{ temperature:50, temperatureApparent:50, dewPoint:40, humidity:50, precipitationProbability:0, windSpeed:5, windGust:8, windDirection:200, uvIndex:1, weatherCode:1000 } })) } });
const ok = body => () => new Response(JSON.stringify(body)), no = status => () => new Response("{}", { status }), offline = () => { throw new TypeError("Failed to fetch"); };

async function load(at, { main, backup = no(500), air, place }) {
  mock.timers.enable({ apis:["Date"], now:at });
  const asked = [], midnight = new Date(at).setHours(0, 0, 0, 0);
  const airBody = { hourly:{ time:Array.from({ length:72 }, (_, i) => midnight / 1000 + i * HOUR), us_aqi:Array(72).fill(40) } };
  mock.method(globalThis, "fetch", async url => {
    const host = new URL(url).host; asked.push(host);
    return host.startsWith("air") ? (air || ok(airBody))() : host === "api.open-meteo.com" ? (main || ok(meteo(midnight)))() : backup();
  });
  try { return { weather:await fetchLiveWeather({ lat:40.79, lon:-73.99, ...place }, "test"), asked }; }
  catch (err) { return { err, asked }; }
  finally { mock.restoreAll(); mock.timers.reset(); }
}
const times = ["05:10", "09:00", "13:20", "17:45", "20:50"].map(t => new Date(`2027-01-05T${t}:00`));

test("Open-Meteo is asked first and Tomorrow.io is left alone", async () => {
  for (const at of times) {
    const { weather, asked } = await load(at, {});
    assert.equal(weather.source, "Open-Meteo");
    assert.ok(!asked.includes("api.tomorrow.io"));
    assert.equal(weather.today.hours[12].aqi, 40);
  }
});

test("Today and Tomorrow both have every hour from 5am to 11pm, at any time of day", async () => {
  for (const at of times) {
    const { weather } = await load(at, {});
    for (const day of [weather.today, weather.tomorrow]) for (let hr = 5; hr <= 23; hr++) assert.ok(day.hours.some(h => h.hr === hr), `${hr}:00`);
    assert.equal(pickWindow(weather.tomorrow.hours).windows.at(-1).end, 23);
    const now = at.getHours() + at.getMinutes() / 60;
    assert.ok(pickWindow(weather.today.hours, { now }).windows.every(w => w.start >= now && w.end <= 23));
  }
});

test("the night the clocks change, tomorrow's hours are still right", async () => {
  for (const [at, noon] of [["2027-03-13T20:00:00", "2027-03-14T12:00:00-04:00"], ["2027-11-06T20:00:00", "2027-11-07T12:00:00-05:00"]]) {
    const start = new Date(at).setHours(0, 0, 0, 0), body = meteo(start), i = body.hourly.time.indexOf(new Date(noon) / 1000);
    body.hourly.temperature_2m[i] = 77;
    const { weather } = await load(new Date(at), { main:ok(body) });
    assert.equal(weather.tomorrow.hours.find(h => h.t === 77).hr, 12);
    assert.ok(weather.tomorrow.hours.some(h => h.hr === 23));
  }
});

test("Tomorrow.io steps in when Open-Meteo refuses, breaks, is unreachable or sends nothing usable", async () => {
  for (const main of [no(429), no(503), offline, ok({ hourly:{ time:[] } }), ok({})]) {
    const { weather } = await load(times[1], { main, backup:ok(tomorrowIo(times[1])) });
    assert.equal(weather.source, "Tomorrow.io");
    assert.equal(weather.today.hours[0].hr, 9);
  }
});

test("no air quality still gives a forecast", async () => {
  for (const air of [no(429), offline, ok(null)]) {
    const { weather } = await load(times[1], { air });
    assert.equal(weather.source, "Open-Meteo");
    assert.equal(weather.today.hours[12].aqi, null);
  }
});

test("when both fail, a refusal is told apart from a lost connection", async () => {
  assert.equal((await load(times[1], { main:no(429), backup:no(429) })).err.refused, true);
  assert.equal((await load(times[1], { main:no(503), backup:no(429) })).err.refused, true);
  assert.equal((await load(times[1], { main:offline, backup:offline })).err.refused, false);
});

// The phone is in New York, the run is somewhere else
const AWAY = [
  { lat:34.05, lon:-118.24, tz:"America/Los_Angeles", offset:"-08:00" }, { lat:51.5, lon:-0.12, tz:"Europe/London", offset:"+00:00" },
  { lat:28.61, lon:77.21, tz:"Asia/Kolkata", offset:"+05:30" }, { lat:35.68, lon:139.69, tz:"Asia/Tokyo", offset:"+09:00" }, { lat:1.87, lon:-157.43, tz:"Pacific/Kiritimati", offset:"+14:00" },
];
const MIN = 60000, off = o => (o[0] === "-" ? -1 : 1) * (+o.slice(1, 3) * 60 + +o.slice(4)) * MIN;

test("a place in another time zone gets its own days, hours and sun, at any time of day", async () => {
  for (const { offset, ...place } of AWAY) for (const at of times) {
    const there = new Date(+at + off(offset)), midnight = Date.UTC(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate()) - off(offset);
    const body = { ...meteo(midnight), timezone:place.tz };
    body.hourly.temperature_2m[24 + 15] = 77; // 3pm tomorrow, over there
    const { weather } = await load(at, { main:ok(body), place:{ ...place, tz:undefined } });
    assert.equal(weather.tz, place.tz);
    assert.equal(weather.today.label, there.toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric", timeZone:"UTC" }));
    for (const day of [weather.today, weather.tomorrow]) assert.deepEqual(day.hours.map(h => h.hr), Array.from({ length:24 }, (_, i) => i));
    assert.equal(weather.tomorrow.hours.find(h => h.t === 77).hr, 15);
    assert.ok(weather.today.sunTimes.sunrise > 5 && weather.today.sunTimes.sunrise < 9 && weather.today.sunTimes.sunset > 15 && weather.today.sunTimes.sunset < 20, place.tz);
  }
});

test("the backup also uses the place's time zone: from the air quality answer, or else the one we saved", async () => {
  const at = new Date("2027-01-05T09:00:00-05:00"), LA = AWAY[0]; // 6am in Los Angeles
  const backup = ok(tomorrowIo(at)), air = ok({ timezone:LA.tz, hourly:{ time:[at / 1000], us_aqi:[33] } });
  for (const [x, aqi] of [[{ air, place:{ ...LA, tz:undefined } }, 33], [{ air:offline, place:LA }, null]]) {
    const { weather } = await load(at, { main:no(503), backup, ...x });
    assert.equal(weather.tz, LA.tz);
    assert.equal(weather.today.hours[0].hr, 6);
    assert.equal(weather.today.hours[0].aqi, aqi);
  }
});
