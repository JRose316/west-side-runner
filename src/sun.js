// Sunrise and sunset for any place and day, worked out from its latitude and longitude.
// No service to call, so it can't fail or run out. Good to a couple of minutes.
// The method is the standard sunrise equation: https://en.wikipedia.org/wiki/Sunrise_equation

import { dayAt, wallTime } from "./clock.js";

const RAD = Math.PI / 180, DAY = 86400000, sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD);

// day is a date like "2026-12-30". Both come back as hours on the clock there, like the forecast: 16.65 is 4:39 PM
export function sunTimes(day, lat, lon, tz) {
  const midnight = Date.parse(day + "T00:00:00Z"), utcNoon = midnight + DAY / 2;
  const noonThere = utcNoon - (wallTime(new Date(utcNoon), tz) - utcNoon); // the moment it's noon there
  const since2000 = ms => ms / DAY + 2440587.5 - 2451545;
  // The moment the sun is highest over this longitude, on that day
  const n = Math.round(since2000(noonThere) + lon / 360), mean = n - lon / 360;
  const M = (357.5291 + 0.98560028 * mean) % 360;
  const C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const L = (M + C + 282.9372) % 360;
  const highest = mean + 0.0053 * sin(M) - 0.0069 * sin(2 * L);
  const tilt = Math.asin(sin(L) * sin(23.4397));
  const half = (sin(-0.833) - sin(lat) * Math.sin(tilt)) / (cos(lat) * Math.cos(tilt));
  if (half <= -1) return { sunrise:0, sunset:24 };      // the sun never sets, like June in the far north
  if (half >= 1) return { sunrise:12, sunset:12.01 };   // it never rises
  const w = Math.acos(half) / RAD / 360;
  const clock = days => (wallTime(new Date((days + 2451545 - 2440587.5) * DAY), tz) - midnight) / 3600000;
  return { sunrise:clock(highest - w), sunset:clock(highest + w) };
}

export const sunNow = (date, { lat, lon, tz }) => sunTimes(dayAt(date, tz), lat, lon, tz);
