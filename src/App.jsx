import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { pickWindow, DEAL_BREAKERS } from "./scoring.js";
import { fetchLiveWeather } from "./forecast.js";
import { skyAt } from "./sky.js";
import { dayAt, dayLabel, sameClock, timeAt } from "./clock.js";
import { sunNow } from "./sun.js";
import { sceneFor } from "./landmarks.jsx";
import { decode } from "./line.js";
import { miles } from "./route.js";
import { kept, updateIfNew } from "./update.js";
import { airWord, clockText, compassWord, degrees, dewWord, doShare, getDirection, getLocationName, getNow, getWhyExplainer, isTodayOver, makeFallbackDay, scoreWord, submitFeedback, REST_DAYS } from "./run.js";
import { Logo, Track } from "./ui/art.jsx";
import { Bib, BigNumber, WindowNumber } from "./ui/bib.jsx";
import { Wear } from "./ui/kit.jsx";
import { Hours } from "./ui/hours.jsx";
import { Icon, WindArrow } from "./ui/icons.jsx";
import { Intro, wantsIntro } from "./ui/intro.jsx";
import { MapSheet, Strip } from "./ui/strip.jsx";
import { Settings, TRACKS } from "./ui/settings.jsx";
import { ChangePlace, Welcome } from "./ui/welcome.jsx";

const DEFAULT_LOC = { lat:40.794, lon:-73.9916, tz:"America/New_York", name:"Upper West Side, NYC" };
const DEFAULT_SETTINGS = { distance:5.0, pace:540, apiKey:"ENu4XXZ57XWQUSkwSQ1iYw7waGmDXhWV", daylightOnly:false, tempUnit:"F", theme:"auto", track:"sunset" };
const TOP_COLOR = { sunset:["#3b78d6","#0b1238"], forest:["#23965f","#0f4a30"], ocean:["#2f7fd0","#0b2c52"], ember:["#c8453a","#4e1414"], blaze:["#d96a2b","#57260d"], storm:["#7a4cc4","#2a1650"] };

const read = (store, key) => { try { return JSON.parse(store.getItem(key) || "null"); } catch { return null; } };
const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); } catch {} };
const loadRoutes = () => import("./ui/routekit.jsx"); // everything that needs the map, about as big as a photo
const seasonal = loc => { const day = plus => makeFallbackDay(dayAt(new Date(), loc.tz, plus), loc); return { isLive:false, tz:loc.tz, today:day(0), tomorrow:day(1) }; };
const quality = s => s == null ? "" : s >= 65 ? "" : s >= 45 ? "fair" : "bad";

export default function App() {
  const [phase, setPhase] = useState("init"); // init, location, loading, ready, error
  const [location, setLocation] = useState(null);
  const [weather, setWeather] = useState(null);
  const [view, setView] = useState(kept?.view === "tomorrow" ? "tomorrow" : "today");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showPlaces, setShowPlaces] = useState(false); // the pop-up from tapping the place name
  const [loadError, setLoadError] = useState("");
  const [showInstall, setShowInstall] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [intro, setIntro] = useState(() => !kept && wantsIntro());
  const [clock, setClock] = useState(0);
  // The route: picked from the strip on the bib. Null is the usual best time for where you are
  const [route, setRoute] = useState(null), [sheet, setSheet] = useState(null), [thinking, setThinking] = useState(null); // sheet: the map is open. thinking: the runner is on screen, with this name
  const [kit, setKit] = useState(null), [kitFailed, setKitFailed] = useState(false); // the map's own download
  const lastTry = useRef(0); // when we last tried a background refresh
  const key = settings.apiKey || DEFAULT_SETTINGS.apiKey;

  const tz = weather?.tz || (location || DEFAULT_LOC).tz; // the clock where the run is, not the phone's

  // ─── Theme: Auto goes dark between sunset and sunrise ───
  const isDark = useMemo(() => {
    if (settings.theme === "dark") return true;
    if (settings.theme === "light") return false;
    const now = new Date(), place = { ...(location || DEFAULT_LOC), tz }, h = timeAt(now, tz), sun = sunNow(now, place);
    return h < sun.sunrise || h >= sun.sunset;
  }, [settings.theme, location, tz, weather, clock]);
  const track = TRACKS[settings.track] ? settings.track : "sunset";
  useEffect(() => {
    const root = document.documentElement, color = TOP_COLOR[track][isDark ? 1 : 0];
    root.dataset.theme = isDark ? "dark" : "light"; root.dataset.track = track;
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = color; });
  }, [isDark, track]);

  // ─── Forecast ───
  // Open on Tomorrow once there's no run left today. After an update, stay on the tab you were on
  const daylight = useRef(false), stay = useRef(!!kept?.view); daylight.current = settings.daylightOnly;
  const open = useCallback(forecast => {
    setWeather(forecast); setPhase("ready");
    if (!stay.current) setView(isTodayOver(forecast, daylight.current) ? "tomorrow" : "today");
    stay.current = false;
  }, []);
  const turn = useRef(0); // goes up with each change of place, so a slow answer for the last place is dropped
  const loadWeather = useCallback(async (loc, apiKey) => {
    const mine = ++turn.current;
    setPhase("loading"); setLoadError("");
    try {
      const live = await fetchLiveWeather(loc, apiKey);
      if (mine !== turn.current) return;
      open(live);
      // Remember the place's time zone, for when a forecast can't be loaded
      const saved = read(localStorage, "wsr_loc");
      if (live.tz && saved && saved.lat === loc.lat && saved.lon === loc.lon && saved.tz !== live.tz) {
        write(localStorage, "wsr_loc", { ...saved, tz:live.tz });
        setLocation(now => now && now.lat === loc.lat && now.lon === loc.lon ? { ...now, tz:live.tz } : now);
      }
    }
    catch (err) {
      if (mine !== turn.current) return;
      if (err.refused) { setLoadError("The weather services aren't answering right now. Try again in a few minutes."); setPhase("error"); return; }
      open(seasonal(loc));
    }
  }, [open]);

  // Start: use the saved place and settings, or ask where you are
  useEffect(() => {
    const place = read(localStorage, "wsr_loc"), saved = read(localStorage, "wsr_settings");
    if (saved) setSettings({ ...DEFAULT_SETTINGS, ...saved, pace:saved.pace && saved.pace < 60 ? saved.pace * 60 : saved.pace || DEFAULT_SETTINGS.pace });
    if (place) {
      setLocation(place); loadWeather(place, saved?.apiKey || DEFAULT_SETTINGS.apiKey);
      // Places saved before the landmarks came along don't say which state or country they're in, so look that up once
      if (!place.country) getLocationName(place.lat, place.lon).then(({ region, country }) => {
        if (!country) return;
        const here = p => p && p.lat === place.lat && p.lon === place.lon, saved = read(localStorage, "wsr_loc");
        setLocation(now => here(now) ? { ...now, region, country } : now);
        if (here(saved)) write(localStorage, "wsr_loc", { ...saved, region, country });
      });
    }
    else setPhase("location");
  }, [loadWeather]);

  // Coming back to the app: move the clock on, and get a new forecast if this one is over 30 minutes old
  useEffect(() => {
    if (phase !== "ready" || !weather || !location) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      setClock(c => c + 1);
      if (weather.today.label !== dayLabel(dayAt(new Date(), tz))) { loadWeather(location, key); return; }
      if (Date.now() - (weather.fetchedAt || 0) < 30 * 60000 || Date.now() - lastTry.current < 5 * 60000) return;
      lastTry.current = Date.now();
      const mine = turn.current;
      fetchLiveWeather(location, key).then(w => { if (mine === turn.current) setWeather(w); }).catch(() => {});
    };
    const timer = setInterval(check, 60000);
    const back = () => {
      if (document.visibilityState === "visible" && isTodayOver(weather, daylight.current)) setView("tomorrow");
      check();
    };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", back); };
  }, [phase, weather, location, tz, key, loadWeather]);

  // Coming back to the app: load the newest version if there is one, but not while a pop-up or a route is open
  const now = useRef(); now.current = { view, busy:showSettings || showPlaces || !!sheet || !!route };
  const update = useCallback(() => { if (!now.current.busy) updateIfNew({ view:now.current.view }, () => !now.current.busy); }, []);
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") update(); };
    document.addEventListener("visibilitychange", back); addEventListener("pageshow", back);
    return () => { document.removeEventListener("visibilitychange", back); removeEventListener("pageshow", back); };
  }, [update]);

  const refresh = useCallback(() => {
    const at = location || DEFAULT_LOC, mine = turn.current;
    update();
    setRefreshing(true);
    fetchLiveWeather(at, key).then(w => { if (mine === turn.current) setWeather(w); }).catch(() => {}).finally(() => setRefreshing(false));
  }, [location, key, update]);
  const pull = usePull(phase === "ready" && !refreshing && !showSettings && !showPlaces && !sheet, refresh);

  // ─── Route ───
  const getKit = useCallback(() => loadRoutes().then(k => setKit(k), () => setKitFailed(true)), []);
  useEffect(() => { // fetch the map's code once the page has settled, so the strip opens straight away
    if (phase !== "ready" || kit || navigator.connection?.saveData) return;
    const t = setTimeout(getKit, 2500);
    return () => clearTimeout(t);
  }, [phase, kit, getKit]);
  const openMap = useCallback(from => { if (!kit) { setKitFailed(false); getKit(); } setSheet({ from }); }, [kit, getKit]);
  const pickRoute = useCallback(r => { setRoute(r); setSheet(null); scrollTo(0, 0); }, []);
  const clearRoute = useCallback(() => { setRoute(r => { if (r?.fresh) try { localStorage.removeItem("wsr_drawing"); } catch {} return null; }); scrollTo({ top:0, behavior:"smooth" }); }, []);
  const [routeWeather, routeProblem, again] = useRouteWeather(route, weather, location || DEFAULT_LOC, key);

  // ─── Place ───
  const grant = useCallback(async (lat, lon) => {
    const mine = ++turn.current;
    setShowPlaces(false); setPhase("loading"); setRoute(null); setLocation(null); scrollTo(0, 0);
    const place = { lat, lon, ...(await getLocationName(lat, lon)) };
    if (mine !== turn.current) return;
    setLocation(place); write(localStorage, "wsr_loc", place);
    loadWeather(place, key);
  }, [loadWeather, key]);
  const choose = useCallback(({ lat, lon, name, region, country }) => {
    const place = { lat, lon, name, region, country };
    setShowPlaces(false); setLocation(place); setRoute(null); write(localStorage, "wsr_loc", place); scrollTo(0, 0);
    loadWeather(place, key);
  }, [loadWeather, key]);
  const skip = useCallback(() => { setLocation(DEFAULT_LOC); loadWeather(DEFAULT_LOC, key); }, [loadWeather, key]);
  const move = useCallback(() => {
    turn.current++;
    try { localStorage.removeItem("wsr_loc"); } catch {}
    setShowSettings(false); setRoute(null); setLocation(null); setWeather(null); setPhase("location"); scrollTo(0, 0);
  }, []);
  const save = useCallback(s => { setSettings(s); write(localStorage, "wsr_settings", s); }, []);

  // ─── Add to Home Screen tip ───
  useEffect(() => {
    if (phase !== "ready" || read(sessionStorage, "pwa_dismissed")) return;
    const t = setTimeout(() => setShowInstall(true), 3000);
    return () => clearTimeout(t);
  }, [phase]);

  const strip = <Strip route={route} gone={!!sheet?.from} onOpen={openMap} onClear={clearRoute} onRoute={setRoute} />;
  let page;
  if (phase === "location") page = <Welcome onGrant={grant} onPlace={choose} onSkip={skip} />;
  else if (phase === "error") page = (
    <main><header><Logo /></header>
      <section className="card message"><h2>Couldn't load the forecast</h2><p>{loadError}</p>
        <button className="main" onClick={() => loadWeather(location || DEFAULT_LOC, key)}>Try again</button>
        <button className="link" onClick={() => open(seasonal(location || DEFAULT_LOC))}>Use seasonal estimates instead</button>
        <small>Seasonal estimates are typical numbers for this time of year, not today's weather.</small>
      </section></main>
  );
  else page = (
    <main style={{ transform:pull.distance || refreshing ? `translateY(${refreshing ? 54 : Math.min(pull.distance * 0.5, 60)}px)` : undefined, transition:pull.distance ? "none" : undefined }}>
      <header>
        <div><Logo /><p><button className="place" aria-haspopup="dialog" onClick={() => setShowPlaces(true)}>{location?.name || "Finding you"}<Icon n="down" s={15} /></button>{weather && phase === "ready" && <span className={weather.isLive ? "live" : "guess"}>{weather.isLive ? "Live" : "Estimate, not live"}</span>}{weather && phase === "ready" && !sameClock(tz) && <span className="there">{clockText(timeAt(new Date(), tz))} there now</span>}</p></div>
        <button className="gear" aria-label="Settings" onClick={() => setShowSettings(true)}><Icon n="sliders" s={26} /></button>
      </header>
      <div className="days" data-at={view}>
        {[["today", "Today"], ["tomorrow", "Tomorrow"]].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
      </div>
      {phase === "ready" && weather
        ? route && kit ? <kit.RouteDay key={route.line + view} route={route} view={view} weather={routeWeather} problem={routeProblem} location={location || DEFAULT_LOC} settings={settings} strip={strip} end={<About updated={routeWeather?.fetchedAt} source={routeWeather?.source} />} onAgain={again} onTomorrow={() => setView("tomorrow")} />
        : <Day key={view} view={view} weather={weather} location={location || DEFAULT_LOC} settings={settings} strip={strip} onTomorrow={() => setView("tomorrow")} />
        : <section className="bib waiting" aria-busy="true"><div className="art" /><p>Finding your best time</p></section>}
    </main>
  );

  return (
    <>
      <div className="page"><Track />{page}</div>
      {(pull.distance > 10 || refreshing) && <div className="pull"><i className={refreshing ? "spin" : ""} style={{ transform:refreshing ? undefined : `rotate(${pull.distance * 3}deg)` }} />{refreshing ? "Updating forecast" : pull.distance > 72 ? "Let go to refresh" : "Pull to refresh"}</div>}
      {sheet && <MapSheet from={sheet.from} onClose={() => setSheet(null)}>{moving =>
        kit ? <kit.Picker wait={moving} place={location || DEFAULT_LOC} edit={route} onThink={setThinking} onPick={pickRoute} />
          : <section className="card message">{kitFailed ? <><h2>The map didn't load</h2><p>Check your connection, then open the page again.</p><button className="main" onClick={() => window.location.reload()}>Open the page again</button></> : <p>Opening the map</p>}</section>}</MapSheet>}
      {thinking !== null && kit && <kit.Thinking scene={sceneFor(location || DEFAULT_LOC)} name={thinking || (route ? route.name : "Your route")} ready={!!route && !sheet && !!(routeWeather || routeProblem)} onDone={() => setThinking(null)} />}
      {showInstall && !intro && !sheet && <Install onDismiss={() => { setShowInstall(false); write(sessionStorage, "pwa_dismissed", 1); }} />}
      {showSettings && <Settings settings={settings} place={location?.name || "New York City"} onSave={save} onClose={() => setShowSettings(false)} onMove={move} />}
      {showPlaces && <ChangePlace onGrant={grant} onPlace={choose} onClose={() => setShowPlaces(false)} />}
      {intro && <Intro onDone={() => setIntro(false)} />}
    </>
  );
}

// ─── The forecast along a route ────────────────────────────────────────────────
// Close by, it's the one we already have. More than 3 miles off, it's asked for again, and whenever the page's own forecast is renewed
function useRouteWeather(route, weather, location, key) {
  const [found, setFound] = useState({}), [tries, setTries] = useState(0);
  const at = useMemo(() => { if (!route) return null; const path = decode(route.line); return path[Math.floor(path.length / 2)]; }, [route?.line]);
  const near = !!at && !!weather?.isLive && miles(at, [location.lat, location.lon]) <= 3, id = at && `${at}|${tries}|${weather?.fetchedAt}`;
  useEffect(() => {
    if (!at || near) return;
    let on = true;
    fetchLiveWeather({ lat:at[0], lon:at[1], tz:location.tz }, key).then(w => { if (on) setFound({ at, weather:w }); }).catch(() => { if (on) setFound(f => f.at === at && f.weather ? f : { at, problem:"The forecast didn't load, so there's no best time yet." }); });
    return () => { on = false; };
  }, [id, near]);
  const mine = found.at === at ? found : {};
  return [near ? weather : mine.weather || null, near ? "" : mine.problem || "", () => { setFound({}); setTries(n => n + 1); }];
}

// ─── One day: Today or Tomorrow ────────────────────────────────────────────────
function Day({ view, weather, location, settings, strip, onTomorrow }) {
  const day = weather[view], sun = day.sunTimes, unit = settings.tempUnit || "F";
  // For today: only windows that start from now on
  const now = view === "today" ? timeAt(new Date(), weather.tz) : null;
  const { hours, windows, top, best } = pickWindow(day.hours || [], { now, sunTimes:sun, daylightOnly:settings.daylightOnly });
  const left = hours.filter(h => h.hr >= 5 && h.hr <= 22 && (now === null || h.hr + 1 > Math.ceil(now * 4) / 4));
  const scene = useMemo(() => sceneFor(location), [location]);
  const estimate = !weather.isLive && <p className="note alone"><b>The live forecast isn't loading.</b> These are typical numbers for this time of year, not {view === "today" ? "today" : "tomorrow"}'s weather. Pull down to try again.</p>;

  if (!best) {
    const over = !windows.length, evening = over && view === "today" && !settings.daylightOnly;
    const msg = !over ? REST_DAYS[new Date().getDate() % REST_DAYS.length]
      : evening ? { title:"That's it for today", sub:"There's no 2-hour window left before 11 PM." }
      : { title:"No window left", sub:settings.daylightOnly ? "There's no 2-hour window in daylight. You can turn off daylight runs in Settings." : "There isn't enough forecast for this day yet." };
    return <>
      {estimate}
      <Bib title={msg.title} sub={day.label} sky={skyAt(top ? top.start + 1 : 21, sun)} scene={scene} wet={top && top.p >= 50 && (top.snow ? "snow" : "rain")}>
        <BigNumber label={over ? "Done" : "Rest"}>{over ? "DONE" : "REST"}</BigNumber>
        <div className="rest"><p>{msg.sub}</p>
          {top && <p>The best window scores only <b>{top.score}</b>, from {clockText(top.start)} to {clockText(top.end)}.{top.dealBreakers.length > 0 && ` ${top.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}.`}</p>}
          {view === "today" && <button className="main" onClick={onTomorrow}>See tomorrow</button>}
        </div>
      </Bib>
      {strip}
      <Hours hours={left} best={null} sun={sun} unit={unit} />
      <About updated={weather.fetchedAt} source={weather.source} />
    </>;
  }

  const back = best.start + Math.round(settings.distance * settings.pace / 60) / 60;
  const going = getNow(windows, best, now);
  const pace = `${Math.floor(settings.pace / 60)}:${String(settings.pace % 60).padStart(2, "0")}`;
  const mph = v => v == null ? "–" : `${v} mph`;
  const dir = getDirection(best.wd, best.w);
  const blows = Number.isFinite(best.wd) && best.w > 0; // the forecast has one direction, shared by the wind and its gusts
  const tags = [
    ["temp", "Feels like", degrees(best.feels, unit), best.bd.temperature],
    [best.snow ? "snow" : "rain", best.snow ? "Snow" : "Rain", `${best.p}%`, best.bd.precipitation],
    ["wind", "Wind", mph(best.w), best.bd.wind],
    ["gust", "Gusts", mph(best.gust), best.bd.wind],
    ["dew", "Dew point", degrees(best.dew, unit), best.bd.dewPoint],
  ];
  return <>
    {estimate}
    <Bib title="Best time to run" sub={day.label} sky={skyAt(best.start + 1, sun)} scene={scene} wet={best.p >= 50 && (best.snow ? "snow" : "rain")}>
      <WindowNumber start={best.start} end={best.end} />
      <div className="score"><div className={"badge " + quality(best.score)}><b>{best.score}</b><span>{scoreWord(best.score)}</span></div>
        <p><b>Back by {clockText(back)}</b>{settings.distance} {settings.distance === 1 ? "mile" : "miles"} at {pace} per mile</p></div>
      {going && <div className="score going"><div className={"badge line " + quality(going.score)}>{going.isBest ? <b>NOW</b> : <><b>{going.score}</b><span>{scoreWord(going.score)}</span></>}</div><p><b>{going.headline}</b>{going.detail}</p></div>}
      <div className={"tags" + (blows ? " blows" : "")}>
        {tags.map(([icon, name, value, s]) => <div key={name}><span className="icons"><Icon n={icon} className={quality(s)} />{blows && (icon === "wind" || icon === "gust") && <WindArrow from={best.wd} />}</span><b>{value}</b><span>{name}</span></div>)}
        {blows && <p>From the {compassWord(best.wd)}</p>}
      </div>
    </Bib>
    {strip}
    <Hours hours={left} best={best} sun={sun} unit={unit} />
    <section className="card dir">
      <svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="53" />{dir.calm ? <path d="M14 47h54a12 12 0 1 0-12-12M14 63h70a11 11 0 1 1-11 11" className="calm" /> : <path d="M55 18 27 52h17v38h22V52h17Z" transform={`rotate(${best.wd} 55 55)`} />}</svg>
      <div><h2>{dir.headline}</h2><p>{dir.detail}</p></div>
    </section>
    <Wear best={best} unit={unit} />
    <Why best={best} unit={unit} />
    <Finish best={best} day={day} view={view} location={location} unit={unit} />
    <About updated={weather.fetchedAt} source={weather.source} />
  </>;
}

function Why({ best, unit }) {
  const rows = [
    [best.snow ? "Snow" : "Rain", `${best.p}%`, "precipitation"], ["Wind", `${best.w} mph`, "wind"], ["Feels like", degrees(best.feels, unit), "temperature"],
    ["Dew point", dewWord(best.dew), "dewPoint"], ["Air", airWord(best.aqi), "aqi"], ["Sun strength", best.u >= 8 ? "Very high" : best.u >= 6 ? "High" : best.u >= 3 ? "Medium" : "Low", "uv"],
  ];
  return (
    <section className="card"><h2>Why this time</h2><p>{getWhyExplainer(best, best, unit)}</p>
      <ul className="factors">{rows.map(([name, value, k]) => <li key={k}><span>{name}</span><i><u className={quality(best.bd[k])} style={{ width:`${best.bd[k] ?? 0}%` }} /></i><b>{value}</b></li>)}</ul>
    </section>
  );
}

function Finish({ best, day, view, location, unit }) {
  const [vote, setVote] = useState(null), [shared, setShared] = useState("");
  const share = async () => {
    const r = await doShare(best, best, day.label, location.name || "NYC", unit);
    if (r) { setShared(r === "copied" ? "Copied" : "Shared"); setTimeout(() => setShared(""), 2500); }
  };
  const tap = v => { setVote(vote === v ? null : v); if (vote !== v) submitFeedback(v, best, best, location.name, view); };
  return (
    <section className="card finish">
      <div><h2>{vote === "up" ? "Thanks!" : vote === "down" ? "Got it, thanks" : "Was this helpful?"}</h2>
        <span><button aria-label="Yes" aria-pressed={vote === "up"} onClick={() => tap("up")}><Icon n="thumb" s={26} /></button><button aria-label="No" aria-pressed={vote === "down"} onClick={() => tap("down")}><Icon n="thumb" s={26} className="flip" /></button></span></div>
      <button className="main" onClick={share}><Icon n="share" s={22} />{shared || "Share this forecast"}</button>
    </section>
  );
}

const SOURCES = { "Open-Meteo":["Open-Meteo.com", "https://open-meteo.com/"], "Tomorrow.io":["Tomorrow.io", "https://www.tomorrow.io/"] };

function About({ updated, source }) {
  const min = updated ? Math.round((Date.now() - updated) / 60000) : null;
  return (
    <footer>
      {min !== null && <p>Updated {min < 1 ? "just now" : min === 1 ? "1 minute ago" : `${min} minutes ago`}</p>}
      {SOURCES[source] && <p>Weather data by <a href={SOURCES[source][1]} target="_blank" rel="noopener">{SOURCES[source][0]}</a></p>}
      <details><summary>About tempRUNture</summary>
        <p>tempRUNture is a free running weather forecast app that scores every hour of the day based on six factors: rain, wind and gusts, feels-like temperature, dew point, air quality index (AQI), and UV index. It tells you the best time to run today and tomorrow, with a score out of 100, an outfit recommendation, and advice on which direction to start based on wind.</p>
        <p>Unlike a standard weather app, tempRUNture is built specifically for runners. It weighs each weather factor by how much it actually affects a run, uses the feels-like temperature, and factors in local air quality from Open-Meteo. It works for runners anywhere in the world. Just share your location and get an instant forecast.</p>
        <p>Common questions it answers: What is the best time to run today? Is it too windy to run outside? What should I wear for my run? Is air quality good enough to run? When is the coolest time to run?</p>
        <p>The forecast comes from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), with <a href="https://www.tomorrow.io/" target="_blank" rel="noopener">Tomorrow.io</a> as the backup. Air quality comes from CAMS ENSEMBLE through Open-Meteo. We turn their numbers into the run score.</p>
        <p>Free forever. No account needed. © {new Date().getFullYear()} temprunture.com</p>
      </details>
    </footer>
  );
}

function Install({ onDismiss }) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), android = /android/i.test(navigator.userAgent);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (installed || (!ios && !android)) return null;
  return <div className="install"><img src="/icon-bib-192.png" alt="" /><p><b>Add to your Home Screen</b>Tap {ios ? "Share" : "Menu"}, then Add to Home Screen</p><button aria-label="Dismiss" onClick={onDismiss}><Icon n="close" s={22} /></button></div>;
}

// ─── Pull down to refresh ──────────────────────────────────────────────────────
function usePull(on, refresh) {
  const [distance, setDistance] = useState(0);
  const latest = useRef(refresh); latest.current = refresh;
  useEffect(() => {
    if (!on) return;
    let from = null, d = 0;
    const start = e => { from = scrollY <= 0 ? e.touches[0].clientY : null; d = 0; };
    const drag = e => { if (from === null) return; const dy = e.touches[0].clientY - from; d = dy > 0 && scrollY <= 0 ? Math.min(dy, 120) : 0; setDistance(d); };
    const end = () => { if (d > 72) latest.current(); from = null; d = 0; setDistance(0); };
    addEventListener("touchstart", start, { passive:true }); addEventListener("touchmove", drag, { passive:true }); addEventListener("touchend", end); addEventListener("touchcancel", end);
    return () => { removeEventListener("touchstart", start); removeEventListener("touchmove", drag); removeEventListener("touchend", end); removeEventListener("touchcancel", end); setDistance(0); };
  }, [on]);
  return { distance };
}
