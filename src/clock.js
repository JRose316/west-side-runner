// The clock where the run is, which may not be the clock on the phone: someone in New York can look up Los Angeles.
// tz is a time zone name like "America/Los_Angeles". Without one (or with one the phone doesn't know), it's the phone's own.

const formats = new Map();
function formatFor(tz) {
  if (!formats.has(tz)) {
    const make = timeZone => new Intl.DateTimeFormat("en-US", { timeZone, hourCycle:"h23", year:"numeric", month:"numeric", day:"numeric", hour:"numeric", minute:"numeric", second:"numeric" });
    let format = null; // null: read the phone's own clock
    try { if (tz) format = make(tz); } catch {}
    formats.set(tz, format);
  }
  return formats.get(tz);
}

// What the clock on the wall says there, kept as if it were a UTC time so it can be added to and compared
export function wallTime(date, tz) {
  const format = formatFor(tz);
  if (!format) return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds());
  const p = Object.fromEntries(format.formatToParts(date).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

export const hourAt = (date, tz) => new Date(wallTime(date, tz)).getUTCHours();               // 13
export const timeAt = (date, tz) => (wallTime(date, tz) % 86400000) / 3600000;                 // 13.5 is 1:30 PM
export const dayAt = (date, tz, plus = 0) => new Date(wallTime(date, tz) + plus * 86400000).toISOString().slice(0, 10); // "2026-12-30"
export const dayLabel = day => new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric", timeZone:"UTC" }); // "Wednesday, December 30"
export const sameClock = (tz, date = new Date()) => wallTime(date, tz) === wallTime(date);    // is it the same time there as on this phone?
