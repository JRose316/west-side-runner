import test from "node:test";
import assert from "node:assert/strict";
import { sunNow, sunTimes } from "../src/sun.js";

const near = (hour, text) => { const [h, m] = text.split(":"); assert.ok(Math.abs(hour - (+h + m / 60)) < 0.06, `${hour.toFixed(2)} should be about ${text}`); };
const key = (y, m, d) => [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
const at = (tz, y, m, d, lat, lon) => sunTimes(key(y, m, d), lat, lon, tz);

// The right answers come from the Astral library (NOAA's method)
const PLACES = [
  ["America/New_York", 2026, 12, 30, 40.794, -73.9916, "07:20", "16:37"],
  ["America/New_York", 2026, 6, 21, 40.794, -73.9916, "05:25", "20:31"],
  ["America/New_York", 2026, 3, 8, 40.794, -73.9916, "07:19", "18:55"],
  ["America/New_York", 2026, 11, 1, 40.794, -73.9916, "06:27", "16:52"],
  ["America/Denver", 2026, 12, 30, 39.74, -104.99, "07:21", "16:44"],
  ["America/Denver", 2026, 6, 21, 39.74, -104.99, "05:32", "20:31"],
  ["America/Los_Angeles", 2026, 12, 30, 34.05, -118.25, "06:58", "16:53"],
  ["America/Los_Angeles", 2026, 6, 21, 34.05, -118.25, "05:42", "20:07"],
  ["Pacific/Honolulu", 2026, 12, 30, 21.31, -157.86, "07:09", "18:00"],
  ["Pacific/Honolulu", 2026, 6, 21, 21.31, -157.86, "05:51", "19:16"],
  ["Europe/London", 2026, 12, 30, 51.5, -0.12, "08:07", "16:00"],
  ["Europe/London", 2026, 6, 21, 51.5, -0.12, "04:43", "21:21"],
  ["Australia/Sydney", 2026, 12, 30, -33.87, 151.21, "05:46", "20:09"],
  ["Australia/Sydney", 2026, 6, 21, -33.87, 151.21, "07:00", "16:54"],
  ["Asia/Tokyo", 2026, 12, 30, 35.68, 139.69, "06:51", "16:37"],
  ["Asia/Tokyo", 2026, 6, 21, 35.68, 139.69, "04:26", "19:00"],
  ["Pacific/Auckland", 2026, 12, 30, -36.85, 174.76, "06:04", "20:43"],
  ["Pacific/Auckland", 2026, 6, 21, -36.85, 174.76, "07:34", "17:11"],
];
test("sunrise and sunset match a trusted source around the world", () => {
  for (const [tz, y, m, d, lat, lon, up, down] of PLACES) { const s = at(tz, y, m, d, lat, lon); near(s.sunrise, up); near(s.sunset, down); }
});

test("the phone's own time zone makes no difference, unless the place's zone isn't known", () => {
  for (const phone of ["America/New_York", "Asia/Tokyo", "Pacific/Kiritimati", "UTC"]) {
    process.env.TZ = phone;
    for (const [tz, y, m, d, lat, lon, up, down] of PLACES) { const s = at(tz, y, m, d, lat, lon); near(s.sunrise, up); near(s.sunset, down); }
  }
  process.env.TZ = "America/New_York";
  const s = sunTimes("2026-12-30", 40.794, -73.9916); near(s.sunrise, "07:20"); near(s.sunset, "16:37");
});

test("the answer is the same at any time of day", () => {
  const place = { lat:40.794, lon:-73.9916, tz:"America/New_York" };
  const times = ["00", "05", "12", "19", "23"].map(h => sunNow(new Date(`2026-12-30T${h}:30:00-05:00`), place));
  times.forEach(t => assert.deepEqual(t, times[0]));
});

test("the far north gets a day with no sunset, and a day with no sunrise", () => {
  assert.deepEqual(at("Europe/Oslo", 2026, 6, 21, 69.65, 18.96), { sunrise:0, sunset:24 });
  const dark = at("Europe/Oslo", 2026, 12, 21, 69.65, 18.96);
  assert.ok(dark.sunset - dark.sunrise < 0.1);
});
