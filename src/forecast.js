// Gets the forecast and turns it into one simple list of hours for scoring.
// Main source: Open-Meteo. Its free limit (10,000 requests a day) is counted by internet connection,
// so visitors don't use up each other's share. If it can't answer, Tomorrow.io is asked instead.
// Tomorrow.io allows only 25 requests an hour for all visitors together, so it is never asked first.

import { dayAt, dayLabel, hourAt } from "./clock.js";
import { sunTimes } from "./sun.js";

const num = v => Number.isFinite(v) ? v : null;
const hourKey = d => Math.floor(d / 3600000); // the hour itself, the same everywhere on earth
const usable = h => [h.feels, h.t, h.p, h.w].every(Number.isFinite); // can't be scored without these

// Wind chill (the US National Weather Service formula, made for 50°F and below), fading out by 60°F.
// The weather services switch theirs on suddenly at 40°F, which made 41°F look 8 degrees warmer than 39°F.
// From 60°F up we use the service's own feels-like, which counts humidity in the heat.
export function feelsLike(temp, wind, fromService) {
  if (!Number.isFinite(temp)) return null;
  if (temp >= 60) return num(fromService) ?? temp;
  if (!(wind >= 3)) return temp;
  const t = Math.min(temp, 50), p = Math.pow(wind, 0.16);
  const drop = Math.max(0, t - (35.74 + 0.6215*t - 35.75*p + 0.4275*t*p));
  return temp - drop * Math.min(1, (60 - temp) / 10);
}

// ─── Tomorrow.io ───────────────────────────────────────────────────────────────
export function hoursFromTomorrowIo(data, air = new Map(), tz) {
  const list = data?.timelines?.hourly;
  if (!Array.isArray(list)) throw new Error("Unexpected shape");
  return list.map(({ time, values:v }) => {
    const date = new Date(time), family = Math.floor((v.weatherCode ?? 0) / 1000); // 5 snow, 6 freezing rain, 7 ice pellets, 8 thunderstorm
    const p = num(v.precipitationProbability);
    const icy = [v.freezingRainIntensity, v.sleetIntensity, v.iceAccumulation].some(x => x > 0);
    const rates = [v.rainIntensity, v.snowIntensity, v.sleetIntensity, v.freezingRainIntensity].filter(Number.isFinite);
    return {
      date, hr:hourAt(date, tz), t:num(v.temperature), feels:feelsLike(v.temperature, v.windSpeed, v.temperatureApparent),
      dew:num(v.dewPoint), h:num(v.humidity), p, rainRate:rates.length ? rates.reduce((a, b) => a + b, 0) : null,
      w:num(v.windSpeed), gust:num(v.windGust), wd:num(v.windDirection), u:num(v.uvIndex), cloud:num(v.cloudCover), aqi:air.get(hourKey(date)) ?? null,
      snow:family === 5 || v.snowIntensity > 0,
      ice:family === 6 || family === 7 || (icy && p >= 20),
      storm:family === 8,
    };
  }).filter(usable);
}

// ─── Open-Meteo ────────────────────────────────────────────────────────────────
// Its rain, gusts, UV and weather code describe the hour BEFORE the time shown,
// so the 3pm entry holds what falls from 2 to 3pm. Those are read from the next entry.
// Times are asked for as unix time (seconds), which stays right when the clocks change overnight.
export function hoursFromOpenMeteo(data, air = new Map(), tz = data?.timezone) {
  const H = data?.hourly;
  if (!Array.isArray(H?.time) || !H.temperature_2m) throw new Error("Unexpected shape");
  return H.time.map((time, i) => {
    const date = new Date(time * 1000), next = i + 1, code = H.weather_code?.[next];
    return {
      date, hr:hourAt(date, tz), t:num(H.temperature_2m[i]), feels:feelsLike(H.temperature_2m[i], H.wind_speed_10m?.[i], H.apparent_temperature?.[i]),
      dew:num(H.dew_point_2m?.[i]), h:num(H.relative_humidity_2m?.[i]), p:num(H.precipitation_probability?.[next]),
      rainRate:num(H.precipitation?.[next]), w:num(H.wind_speed_10m?.[i]), gust:num(H.wind_gusts_10m?.[next]),
      wd:num(H.wind_direction_10m?.[i]), u:num(H.uv_index?.[next]), cloud:num(H.cloud_cover?.[i]), aqi:air.get(hourKey(date)) ?? null,
      snow:(code >= 71 && code <= 77) || code === 85 || code === 86,
      ice:[56, 57, 66, 67].includes(code),
      storm:code >= 95 && code <= 99,
    };
  }).filter(usable);
}

export function airByHour(data) {
  const map = new Map();
  data?.hourly?.time?.forEach((time, i) => { const v = num(data.hourly.us_aqi?.[i]); if (v !== null) map.set(hourKey(new Date(time * 1000)), v); });
  return map;
}

// ─── Fetch everything ──────────────────────────────────────────────────────────
async function getJson(url, seconds) {
  const res = await fetch(url, { signal:AbortSignal.timeout(seconds * 1000) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.message || body?.reason || `Error ${res.status}`), { status:res.status });
  return body;
}

const filled = hours => { if (!hours.length) throw new Error("Empty forecast"); return hours; };

// savedZone: the time zone from the last forecast for this place, in case nobody can tell us this time
export async function fetchLiveWeather({ lat, lon, tz:savedZone }, apiKey) {
  // "auto" means the time zone of the place, not of the phone. The answer says which one that is.
  // 3 days, because tomorrow's last hour needs the entry after it
  const place = `latitude=${lat}&longitude=${lon}&timezone=auto&timeformat=unixtime&forecast_days=3`;
  // Both are asked at once. A forecast without air quality is still a good forecast, so that one may fail.
  const airAnswer = getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${place}&hourly=us_aqi`, 8).then(data => ({ air:airByHour(data), tz:data?.timezone })).catch(() => ({ air:new Map() }));
  let all, source, tz;
  try {
    const data = await getJson(`https://api.open-meteo.com/v1/forecast?${place}&hourly=temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,cloud_cover&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch`, 8);
    tz = data?.timezone || savedZone;
    all = filled(hoursFromOpenMeteo(data, (await airAnswer).air, tz)); source = "Open-Meteo";
  } catch (mainError) {
    try {
      const data = await getJson(`https://api.tomorrow.io/v4/weather/forecast?location=${lat},${lon}&timesteps=1h&units=imperial&apikey=${apiKey}`, 12);
      const { air, tz:airZone } = await airAnswer;
      tz = airZone || savedZone; // Tomorrow.io doesn't say
      all = filled(hoursFromTomorrowIo(data, air, tz)); source = "Tomorrow.io";
    } catch (backupError) {
      // refused: a service answered "no" (a limit or the key), so it isn't the visitor's connection
      const refused = [mainError, backupError].some(e => [401, 403, 429].includes(e.status));
      throw Object.assign(new Error("No forecast from either service"), { refused, cause:[mainError, backupError] });
    }
  }

  const day = plus => {
    const key = dayAt(new Date(), tz, plus);
    return { label:dayLabel(key), hours:all.filter(h => dayAt(h.date, tz) === key), sunTimes:sunTimes(key, lat, lon, tz) };
  };
  return { isLive:true, source, tz, fetchedAt:Date.now(), today:day(0), tomorrow:day(1) };
}
