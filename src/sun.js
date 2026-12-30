// Sunrise and sunset for any place and day, worked out from its latitude and longitude.
// No service to call, so it can't fail or run out. Good to a couple of minutes.
// The method is the standard sunrise equation: https://en.wikipedia.org/wiki/Sunrise_equation

const RAD = Math.PI / 180, DAY = 86400000, sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD);

// Both come back as hours on this phone's clock, like the forecast: 16.65 is 4:39 PM
export function sunTimes(date, lat, lon) {
  const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const noonHere = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const since2000 = ms => ms / DAY + 2440587.5 - 2451545;
  // The moment the sun is highest over this longitude, on the day the phone calls today
  const n = Math.round(since2000(noonHere.getTime()) + lon / 360), mean = n - lon / 360;
  const M = (357.5291 + 0.98560028 * mean) % 360;
  const C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const L = (M + C + 282.9372) % 360;
  const highest = mean + 0.0053 * sin(M) - 0.0069 * sin(2 * L);
  const tilt = Math.asin(sin(L) * sin(23.4397));
  const half = (sin(-0.833) - sin(lat) * Math.sin(tilt)) / (cos(lat) * Math.cos(tilt));
  if (half <= -1) return { sunrise:0, sunset:24 };      // the sun never sets, like June in the far north
  if (half >= 1) return { sunrise:12, sunset:12.01 };   // it never rises
  const w = Math.acos(half) / RAD / 360;
  const clock = days => { const d = new Date((days + 2451545 - 2440587.5) * DAY); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + 24 * Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - midnight) / DAY); };
  return { sunrise:clock(highest - w), sunset:clock(highest + w) };
}
