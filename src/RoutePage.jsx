import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchLiveWeather } from "./forecast.js";
import { getLocationName, clockText, compassWord, degrees, scoreWord } from "./run.js";
import { DEAL_BREAKERS } from "./scoring.js";
import { directionWords, isLoop, lengthOf, miles, pickRun, thereAndBack } from "./route.js";
import { toPaths } from "./paths.js";
import { skyAt } from "./sky.js";
import { sunNow } from "./sun.js";
import { timeAt } from "./clock.js";
import { sceneFor } from "./landmarks.jsx";
import { Logo, Track } from "./ui/art.jsx";
import { Bib, WindowNumber } from "./ui/bib.jsx";
import { Icon, WindArrow } from "./ui/icons.jsx";
import { RouteMap } from "./ui/map.jsx";
import { Welcome } from "./ui/welcome.jsx";
import { Wheel } from "./ui/wheel.jsx";

/* A trial, on its own page: draw a route on a map and get the best time to run it. The main page doesn't use any of this */
const NYC = { lat:40.794, lon:-73.9916, tz:"America/New_York", name:"Upper West Side, NYC", region:"US-NY", country:"US" };
const KEY = "ENu4XXZ57XWQUSkwSQ1iYw7waGmDXhWV"; // the same backup weather key as the main page
const FAR = 3; // miles from where the forecast was made before it's asked for again
const read = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
const quality = s => s >= 65 ? "" : s >= 45 ? "fair" : "bad";
const far = d => `${d.toFixed(d < 9.95 ? 1 : 0)} ${d.toFixed(1) === "1.0" ? "mile" : "miles"}`;
const MINUTES = Array.from({ length:11 }, (_, i) => [i + 5, String(i + 5)]), SECONDS = Array.from({ length:12 }, (_, i) => [i * 5, String(i * 5).padStart(2, "0")]);

export default function RoutePage() {
  const saved = useMemo(() => read("wsr_settings") || {}, []);
  const [place, setPlace] = useState(() => read("wsr_loc"));
  const [pace, setPace] = useState(saved.pace >= 60 ? saved.pace : 540);
  const [strokes, setStrokes] = useState(() => read("wsr_route") || []); // each line drawn: { path, snapped }
  const [back, setBack] = useState(false), [drawing, setDrawing] = useState(true), [busy, setBusy] = useState(false);
  const [view, setView] = useState("today"), [weather, setWeather] = useState(null), [problem, setProblem] = useState("");
  const [fit, setFit] = useState(() => { const all = strokes.flatMap(s => s.path); return all.length ? all : null; }), [clock, setClock] = useState(0), [tries, setTries] = useState(0);
  const unit = saved.tempUnit || "F", turn = useRef(0);

  // The same light or dark look as the main page
  useEffect(() => {
    const at = { ...(place || NYC), tz:weather?.tz || (place || NYC).tz }, h = timeAt(new Date(), at.tz), sun = sunNow(new Date(), at);
    document.documentElement.dataset.theme = saved.theme === "dark" || (saved.theme !== "light" && (h < sun.sunrise || h >= sun.sunset)) ? "dark" : "light";
    document.documentElement.dataset.track = saved.track || "sunset";
  }, [place, weather, clock]);
  useEffect(() => { const t = setInterval(() => setClock(c => c + 1), 60000); return () => clearInterval(t); }, []);
  useEffect(() => write("wsr_route", strokes), [strokes]);

  // ─── The route ───
  const drawn = useMemo(() => strokes.flatMap((s, i) => i ? s.path.slice(1) : s.path), [strokes]);
  const loop = isLoop(drawn), path = useMemo(() => back && !loop && drawn.length > 1 ? thereAndBack(drawn) : drawn, [drawn, back, loop]);
  const total = lengthOf(path), rough = strokes.some(s => !s.snapped);
  const draw = useCallback(async line => {
    const mine = ++turn.current;
    setBusy(true);
    // Carry on from the end of the last line, and close the loop if this one ends near the start
    const start = drawn[0] || line[0], from = drawn.length ? [drawn.at(-1), ...line] : line;
    const near = lengthOf(drawn) + lengthOf(line) > 0.4 && miles(line.at(-1), start) < Math.max(0.08, lengthOf(line) * 0.05);
    const found = await toPaths(near ? [...from, start] : from);
    if (mine !== turn.current) return; // undone or cleared while waiting
    const path = drawn.length ? [drawn.at(-1), ...found.path] : found.path;
    setStrokes(s => [...s, { ...found, path }]); setFit([...drawn, ...path]); setBusy(false);
  }, [drawn]);
  const undo = () => { turn.current++; setBusy(false); if (!busy) setStrokes(s => s.slice(0, -1)); };
  const clear = () => { turn.current++; setBusy(false); setStrokes([]); setDrawing(true); };

  // ─── The forecast, for where the route is ───
  const middle = drawn.length ? drawn[Math.floor(drawn.length / 2)] : place && [place.lat, place.lon];
  const [asked, setAsked] = useState(null);
  useEffect(() => { if (middle && (!asked || miles(asked, middle) > FAR)) setAsked(middle); }, [middle?.[0], middle?.[1]]);
  useEffect(() => {
    if (!asked) return;
    let on = true; setProblem(""); setWeather(null);
    fetchLiveWeather({ lat:asked[0], lon:asked[1], tz:place?.tz }, KEY).then(w => { if (on) setWeather(w); }).catch(() => { if (on) setProblem("The forecast didn't load, so there's no best time yet."); });
    return () => { on = false; };
  }, [asked, tries]);

  const day = weather?.[view], now = view === "today" && weather ? timeAt(new Date(), weather.tz) : null;
  const pick = useMemo(() => day && path.length > 1 ? pickRun(path, day.hours, { pace, now, sunTimes:day.sunTimes, daylightOnly:!!saved.daylightOnly, loop }) : null, [day, path, pace, clock]);
  const best = pick?.best;

  // Color the route by the wind you'd feel at the best time. Neighboring pieces that feel the same are joined
  const parts = useMemo(() => {
    if (!best) return path.length > 1 ? [{ path, feel:"calm" }] : [];
    const list = [];
    for (const s of best.steps) { const end = list.at(-1); if (end?.feel === s.feel) end.path.push(s.to); else list.push({ feel:s.feel, path:[s.from, s.to] }); }
    return back && !pick.loop ? list.filter((_, i) => list.slice(0, i + 1).reduce((n, p) => n + lengthOf(p.path), 0) <= total / 2 + 0.03) : list; // out and back is one line: show the way out
  }, [best, path, back]);

  const go = p => { setPlace(p); write("wsr_loc", p); };
  if (!place) return <div className="page"><Track /><Welcome onPlace={go} onSkip={() => setPlace(NYC)} onGrant={async (lat, lon) => go({ lat, lon, ...(await getLocationName(lat, lon)) })} /></div>;

  const minute = Math.max(5, Math.min(15, Math.floor(pace / 60))), second = Math.round(pace % 60 / 5) * 5 % 60;
  const words = best && directionWords(best, pick.loop), gain = pick?.other ? best.score - pick.other.score : 0;
  return (
    <div className="page"><Track />
      <main className="route">
        <header><div><Logo /><p>{place.name}<span>Route trial</span></p></div></header>

        <section className="mapcard">
          <RouteMap center={place} drawing={drawing} parts={parts} start={best ? best.path[0] : path[0]} fit={fit} onDraw={draw} />
          <div className="over">
            {total > 0 ? <p className="long"><b>{far(total)}</b>{rough ? "Rough, not on paths" : pick?.loop || loop ? "Loop" : back ? "There and back" : "One way"}</p> : <p className="long"><b>Draw your route</b>Use one finger</p>}
            {best && best.w >= 5 && best.wd !== null && <p className="blow"><WindArrow from={best.wd} />{best.w} mph</p>}
          </div>
          {busy && <p className="busy" role="status">Finding the paths</p>}
          <div className="tools">
            <div className="pick">{[[true, "Draw"], [false, "Move map"]].map(([v, label]) => <button key={label} aria-pressed={drawing === v} onClick={() => setDrawing(v)}>{label}</button>)}</div>
            <button className="tool" onClick={undo} disabled={!strokes.length && !busy}>Undo</button>
            <button className="tool" onClick={clear} disabled={!strokes.length && !busy}>Clear</button>
          </div>
        </section>
        {best && best.w >= 5 && best.wd !== null && <p className="key"><span className="into">Into the wind</span><span className="side">From the side</span><span className="behind">Behind you</span></p>}
        {rough && <p className="note alone"><b>Part of this is only your drawing.</b> The path finder didn't answer or found no path there, so the distance is rough. Tap Undo and draw it again to retry.</p>}
        {total > 0 && !loop && <div className="card row"><span>Run back the same way</span><button type="button" role="switch" aria-checked={back} aria-label="Run back the same way" className="switch" onClick={() => setBack(!back)}><i /></button></div>}

        {total === 0 ? <section className="card how"><h2>How it works</h2>
            <p><b>1. Draw</b>Drag one finger along the streets or paths you'd run. Lift and draw again to add more.</p>
            <p><b>2. Zoom</b>Pinch with two fingers, or tap Move map to look around.</p>
            <p><b>3. See when to go</b>It checks every start time against the wind, rain, temperature and sun along your route.</p>
          </section> : <>
          <div className="days" data-at={view}>{[["today", "Today"], ["tomorrow", "Tomorrow"]].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>
          {problem ? <section className="card message"><h2>No forecast yet</h2><p>{problem}</p><button className="main" onClick={() => setTries(n => n + 1)}>Try again</button></section>
            : !weather ? <section className="card"><p>Checking the weather along your route</p></section>
            : !best ? <section className="card message"><h2>No time left</h2><p>{view === "today" ? `This run doesn't fit before 11 PM${saved.daylightOnly ? " in daylight" : ""} today.` : "There isn't a start time that fits this run."}</p>{view === "today" && <button className="main" onClick={() => setView("tomorrow")}>See tomorrow</button>}</section>
            : <>
              <Bib title={best.score < 35 ? "Better to rest" : "Best for this route"} sub={day.label} sky={skyAt((best.start + best.end) / 2, day.sunTimes)} scene={sceneFor(place)} wet={best.p >= 50 && (best.snow ? "snow" : "rain")}>
                <WindowNumber start={best.start} end={Math.round(best.end * 60) / 60} />
                <div className="score"><div className={"badge " + quality(best.score)}><b>{best.score}</b><span>{scoreWord(best.score)}</span></div>
                  <p><b>Start at {clockText(best.start)}</b>{far(total)} at {minute}:{String(second).padStart(2, "0")} per mile</p></div>
                <div className="tags four">
                  {[["temp", "Feels like", degrees(best.feels, unit)], [best.snow ? "snow" : "rain", best.snow ? "Snow" : "Rain", `${best.p ?? 0}%`], ["wind", "Wind", `${best.w} mph`], ["gust", "Gusts", best.gust === null ? "–" : `${best.gust} mph`]].map(([icon, name, value]) =>
                    <div key={name}><Icon n={icon} /><b>{value}</b><span>{name}</span></div>)}
                </div>
              </Bib>
              <section className="card dir">
                <svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="53" /><path d="M55 18 27 52h17v38h22V52h17Z" transform={`rotate(${words.facing} 55 55)`} /></svg>
                <div><h2>{words.headline}</h2><p>{words.detail}</p>
                  {pick.other && gain > 0 && <p className="more">The other way round scores {pick.other.score}.</p>}
                  {pick.other && gain === 0 && <p className="more">The other way round scores the same.</p>}</div>
              </section>
              {best.w >= 5 && <section className="card"><h2>Wind along the way</h2>
                <div className="split" role="img" aria-label={`Into the wind ${far(best.into)}, from the side ${far(best.side)}, behind you ${far(best.behind)}`}>{["into", "side", "behind"].map(k => best[k] > 0 && <i key={k} className={k} style={{ flexGrow:best[k] * 100 }} />)}</div>
                <ul className="miles">{[["into", "Into the wind"], ["side", "From the side"], ["behind", "Behind you"]].filter(([k]) => best[k] >= 0.05).map(([k, label]) => <li key={k}><span className={k}>{label}</span><b>{far(best[k])}</b></li>)}</ul></section>}
              <section className="card"><h2>Sun and light</h2><p>{light(best, day.sunTimes)}</p></section>
              {best.dealBreakers.length > 0 && <p className="note alone"><b>Careful:</b> {best.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}.</p>}
              <section className="card pace"><h2>Your pace per mile</h2><div className="wheels">
                <Wheel label="Minutes a mile" options={MINUTES} value={minute} onChange={m => setPace(p => m * 60 + p % 60)} /><b>:</b>
                <Wheel label="Seconds" options={SECONDS} value={second} onChange={s => setPace(p => Math.floor(p / 60) * 60 + s)} />
                <span>Minutes</span><i /><span>Seconds</span></div></section>
            </>}
        </>}
        <footer><p>The wind forecast covers the whole area, so it doesn't know about buildings that block it or streets in the shade.</p>
          {weather && <p>Weather by {weather.source === "Tomorrow.io" ? <a href="https://www.tomorrow.io/">Tomorrow.io</a> : <a href="https://open-meteo.com/">Open-Meteo.com</a>}</p>}
          <p>Map by <a href="https://openfreemap.org/">OpenFreeMap</a>, paths by <a href="https://valhalla.openstreetmap.de/">Valhalla and FOSSGIS</a>, both from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p></footer>
      </main>
    </div>
  );
}

function light(run, { sunrise, sunset }) {
  const dark = run.start < sunrise - 0.4 || run.end > sunset + 0.4;
  const glare = run.glare > 0.05 ? `Low sun will be in your eyes for about ${far(Math.max(0.1, run.glare))}, so take sunglasses or a cap.` : "";
  if (dark && !glare) return run.start >= sunset || run.end <= sunrise ? "It'll be dark for this run, so wear something bright." : "Part of this run is in the dark, so wear something bright.";
  return [glare || "No low sun in your eyes at this time.", dark && "Part of the run is in the dark, so wear something bright."].filter(Boolean).join(" ");
}
