import { useEffect, useMemo, useRef, useState } from "react";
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
  // Each line drawn: { id, raw, path, snapped }. path is the drawing itself until the real path is found
  const [strokes, setStrokes] = useState(() => (read("wsr_route") || []).filter(s => s.raw)), [begin, setBegin] = useState(null);
  const [back, setBack] = useState(false), [done, setDone] = useState(false), [live, setLive] = useState(0);
  const [view, setView] = useState("today"), [weather, setWeather] = useState(null), [problem, setProblem] = useState("");
  const [fit, setFit] = useState(() => strokes.length ? { path:strokes.flatMap(s => s.path) } : null), [clock, setClock] = useState(0), [tries, setTries] = useState(0);
  const unit = saved.tempUnit || "F", asking = useRef(false), results = useRef(null);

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
  const total = lengthOf(path), rough = strokes.some(s => s.snapped === false), waiting = strokes.find(s => s.snapped === undefined);
  const draw = (raw, { closed, pixel }) => {
    if (closed && lengthOf(drawn) + lengthOf(raw) > 0.3) raw = [...raw, drawn[0] || raw[0]];
    setStrokes(s => [...s, { id:Date.now() + Math.random(), raw, path:raw, pixel }]);
  };
  // Find the real paths for one line at a time, while you go on drawing
  useEffect(() => {
    if (!waiting || asking.current) return;
    asking.current = true;
    const i = strokes.indexOf(waiting), before = strokes[i - 1]?.path.at(-1);
    toPaths(before ? [before, ...waiting.raw.slice(1)] : waiting.raw, waiting.pixel).then(found => {
      asking.current = false;
      setStrokes(all => all.map(s => s.id === waiting.id ? { ...s, ...found, path:before ? [before, ...found.path] : found.path } : s));
    });
  }, [strokes]);
  const undo = () => setStrokes(s => s.slice(0, -1));
  const clear = () => { setBegin(drawn[0] || begin); setStrokes([]); setBack(false); };
  const finish = () => { setDone(true); setFit({ path:drawn }); };
  const change = () => { setDone(false); setFit({ path:drawn }); scrollTo({ top:0, behavior:"smooth" }); };
  useEffect(() => { if (done && !waiting) results.current?.scrollIntoView({ behavior:"smooth", block:"start" }); }, [done, !waiting]);
  const pen = done || loop ? null : drawn.at(-1) || begin || (place && [place.lat, place.lon]);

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

  const day = weather?.[view];
  const settled = done && !waiting && path.length > 1;
  const picks = useMemo(() => Object.fromEntries(!settled || !weather ? [] : ["today", "tomorrow"].map(id => [id,
    pickRun(path, weather[id].hours, { pace, now:id === "today" ? timeAt(new Date(), weather.tz) : null, sunTimes:weather[id].sunTimes, daylightOnly:!!saved.daylightOnly, loop })])), [settled, weather, path, pace, clock]);
  const pick = picks[view], best = pick?.best;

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

        <section className={"mapcard" + (done ? " done" : "")}>
          <RouteMap center={place} count={strokes.length} parts={parts} start={best ? best.path[0] : path[0]} pen={pen} fit={fit} whole={drawn} onDraw={draw} onStart={!strokes.length && !done ? setBegin : null} onLength={setLive} />
          <div className="over">
            {total + live > 0 ? <p className="long"><b>{far((back && !loop && live ? lengthOf(drawn) : total) + live)}</b>{live ? "Drawing" : rough ? "Rough, not on paths" : waiting ? "Finding the paths" : loop ? "Loop" : back ? "There and back" : "So far"}</p>
              : <p className="long"><b>Drag the yellow dot</b>Or tap where you start</p>}
            {best && best.w >= 5 && best.wd !== null && <p className="blow"><WindArrow from={best.wd} />{best.w} mph</p>}
          </div>
          <div className="tools">{done ? <button className="main plain" onClick={change}>Change my route</button> : <>
            <button className="tool" onClick={undo} disabled={!strokes.length}>Undo</button>
            <button className="tool" onClick={clear} disabled={!strokes.length}>Clear</button>
            <button className="main" onClick={finish} disabled={!strokes.length}>Find my best time</button></>}
          </div>
        </section>
        {best && best.w >= 5 && best.wd !== null && <p className="key"><span className="into">Into the wind</span><span className="side">From the side</span><span className="behind">Behind you</span></p>}
        {!done && total > 0 && !loop && <div className="card row"><span>Run back the same way</span><button type="button" role="switch" aria-checked={back} aria-label="Run back the same way" className="switch" onClick={() => setBack(!back)}><i /></button></div>}
        {rough && <p className="note alone"><b>Part of this is only your drawing.</b> The path finder didn't answer or found no path there, so the distance is rough. Tap {done ? "Change my route, then " : ""}Undo and draw it again to retry.</p>}

        {!done ? <section className="card how">{total === 0 && <h2>How it works</h2>}
            <p><b>Draw</b>Drag the yellow dot along your run. Lift your finger any time, then drag the dot again to keep going.</p>
            <p><b>Move the map</b>Drag anywhere else. Pinch, or tap the plus and minus, to zoom.</p>
            <p><b>Finish</b>Tap Find my best time when the route looks right. You'll get the best time for today and tomorrow.</p>
          </section> : <div ref={results} className="results">
          <div className="days" data-at={view}>{[["today", "Today"], ["tomorrow", "Tomorrow"]].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}{picks[id] && <small>{picks[id].best ? `${clockText(picks[id].best.start)}, score ${picks[id].best.score}` : "No time left"}</small>}</button>)}</div>
          {problem ? <section className="card message"><h2>No forecast yet</h2><p>{problem}</p><button className="main" onClick={() => setTries(n => n + 1)}>Try again</button></section>
            : !weather || !settled ? <section className="card"><p>{waiting ? "Finding the paths you drew" : "Checking the weather along your route"}</p></section>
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
        </div>}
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
