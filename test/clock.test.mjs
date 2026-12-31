process.env.TZ = "America/New_York";
import test from "node:test";
import assert from "node:assert/strict";
import { dayAt, dayLabel, hourAt, sameClock, timeAt } from "../src/clock.js";
import { makeFallbackDay } from "../src/run.js";

const at = new Date("2026-12-31T01:30:00-05:00"); // New Year's Eve, 1:30am in New York

test("the clock and the date are the place's own", () => {
  assert.equal(timeAt(at, "America/Los_Angeles"), 22.5);
  assert.equal(dayAt(at, "America/Los_Angeles"), "2026-12-30");
  assert.equal(dayAt(at, "America/Los_Angeles", 1), "2026-12-31");
  assert.equal(hourAt(at, "Asia/Kolkata"), 12);
  assert.equal(dayAt(at, "America/New_York", 1), "2027-01-01");
  assert.equal(dayLabel("2026-12-30"), "Wednesday, December 30");
});

test("with no time zone, or one the phone doesn't know, the phone's clock is used", () => {
  for (const tz of [undefined, null, "", "Mars/Olympus"]) { assert.equal(timeAt(at, tz), 1.5); assert.equal(dayAt(at, tz), "2026-12-31"); assert.ok(sameClock(tz, at)); }
});

test("two zones with the same time count as the same clock", () => {
  assert.ok(sameClock("America/Detroit", at));
  assert.ok(!sameClock("America/Chicago", at));
});

test("seasonal estimates use the place's day and sun", () => {
  const LA = { lat:34.05, lon:-118.24, tz:"America/Los_Angeles" }, day = makeFallbackDay(dayAt(at, LA.tz), LA);
  assert.equal(day.label, "Wednesday, December 30");
  assert.ok(Math.abs(day.sunTimes.sunrise - 6.97) < 0.1);
});
