// Gets the forecast and turns it into one simple list of hours for scoring.
// Main source: Tomorrow.io. If it can't answer (for example the free plan's 25 requests
// an hour are used up), the real forecast from Open-Meteo is used instead.

const num = v => Number.isFinite(v) ? v : null;
const dayKey = d => d.toLocaleDateString("en-CA"); // 2026-12-30, in the runner's own time zone
const hourKey = d => dayKey(d) + "T" + d.getHours();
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
export function hoursFromTomorrowIo(data, air = new Map()) {
  const list = data?.timelines?.hourly;
  if (!Array.isArray(list)) throw new Error("Unexpected shape");
  return list.map(({ time, values:v }) => {
    const date = new Date(time), family = Math.floor((v.weatherCode ?? 0) / 1000); // 5 snow, 6 freezing rain, 7 ice pellets, 8 thunderstorm
    const p = num(v.precipitationProbability);
    const icy = [v.freezingRainIntensity, v.sleetIntensity, v.iceAccumulation].some(x => x > 0);
    const rates = [v.rainIntensity, v.snowIntensity, v.sleetIntensity, v.freezingRainIntensity].filter(Number.isFinite);
    return {
      date, hr:date.getHours(), t:num(v.temperature), feels:feelsLike(v.temperature, v.windSpeed, v.temperatureApparent),
      dew:num(v.dewPoint), h:num(v.humidity), p, rainRate:rates.length ? rates.reduce((a, b) => a + b, 0) : null,
      w:num(v.windSpeed), gust:num(v.windGust), wd:num(v.windDirection), u:num(v.uvIndex), aqi:air.get(hourKey(date)) ?? null,
      snow:family === 5 || v.snowIntensity > 0,
      ice:family === 6 || family === 7 || (icy && p >= 20),
      storm:family === 8,
    };
  }).filter(usable);
}

// ─── Open-Meteo ────────────────────────────────────────────────────────────────
// Its rain, gusts, UV and weather code describe the hour BEFORE the time shown,
// so the 3pm entry holds what falls from 2 to 3pm. Those are read from the next entry.
export function hoursFromOpenMeteo(data, air = new Map()) {
  const H = data?.hourly;
  if (!Array.isArray(H?.time) || !H.temperature_2m) throw new Error("Unexpected shape");
  return H.time.map((time, i) => {
    const date = new Date(time), next = i + 1, code = H.weather_code?.[next];
    return {
      date, hr:date.getHours(), t:num(H.temperature_2m[i]), feels:feelsLike(H.temperature_2m[i], H.wind_speed_10m?.[i], H.apparent_temperature?.[i]),
      dew:num(H.dew_point_2m?.[i]), h:num(H.relative_humidity_2m?.[i]), p:num(H.precipitation_probability?.[next]),
      rainRate:num(H.precipitation?.[next]), w:num(H.wind_speed_10m?.[i]), gust:num(H.wind_gusts_10m?.[next]),
      wd:num(H.wind_direction_10m?.[i]), u:num(H.uv_index?.[next]), aqi:air.get(hourKey(date)) ?? null,
      snow:(code >= 71 && code <= 77) || code === 85 || code === 86,
      ice:[56, 57, 66, 67].includes(code),
      storm:code >= 95 && code <= 99,
    };
  }).filter(usable);
}

export function airByHour(data) {
  const map = new Map();
  data?.hourly?.time?.forEach((time, i) => { const v = num(data.hourly.us_aqi?.[i]); if (v !== null) map.set(hourKey(new Date(time)), v); });
  return map;
}

// ─── Fetch everything ──────────────────────────────────────────────────────────
async function getJson(url) {
  const res = await fetch(url, { signal:AbortSignal.timeout(12000) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.message || body?.reason || `Error ${res.status}`), { status:res.status });
  return body;
}

export async function fetchLiveWeather(lat, lon, apiKey) {
  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const place = `latitude=${lat}&longitude=${lon}&timezone=${tz}`;
  const [main, airRes, meteo] = await Promise.allSettled([
    getJson(`https://api.tomorrow.io/v4/weather/forecast?location=${lat},${lon}&timesteps=1h&units=imperial&apikey=${apiKey}`),
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${place}&hourly=us_aqi&forecast_days=2`),
    getJson(`https://api.open-meteo.com/v1/forecast?${place}&daily=sunrise,sunset&hourly=temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&forecast_days=2`),
  ]);
  const air = airByHour(airRes.value);
  let all, source = "Tomorrow.io";
  try {
    if (main.status === "rejected") throw main.reason;
    all = hoursFromTomorrowIo(main.value, air);
    if (!all.length) throw new Error("Empty forecast");
  } catch (err) {
    if (meteo.status === "rejected") throw err;
    all = hoursFromOpenMeteo(meteo.value, air);
    if (!all.length) throw err;
    source = "Open-Meteo";
  }

  const now = new Date(), tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  const daily = meteo.value?.daily;
  const clock = (text, usual) => { if (!text) return usual; const d = new Date(text); return d.getHours() + d.getMinutes() / 60; };
  const day = d => {
    const key = dayKey(d), i = daily?.time?.indexOf(key) ?? -1;
    return {
      label:d.toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" }),
      hours:all.filter(h => dayKey(h.date) === key),
      sunTimes:{ sunrise:clock(daily?.sunrise?.[i], 6.5), sunset:clock(daily?.sunset?.[i], 19.5) },
    };
  };
  return { isLive:true, source, fetchedAt:Date.now(), today:day(now), tomorrow:day(tomorrow) };
}
