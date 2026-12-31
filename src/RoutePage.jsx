import { useEffect, useMemo, useRef, useState } from "react";
import { fetchLiveWeather } from "./forecast.js";
import { getLocationName, clockText, compassWord, degrees, scoreWord } from "./run.js";
import { DEAL_BREAKERS } from "./scoring.js";
import { directionWords, isLoop, lengthOf, miles, pickRun, smooth, thereAndBack } from "./route.js";
import { guessRoute } from "./paths.js";
import { popularNear } from "./popular.js";
import { findNearby } from "./nearby.js";
import { keepRoute, pathOf, readRoutes, renameRoute, writeRoutes } from "./saved.js";
import { skyAt } from "./sky.js";
import { sunNow } from "./sun.js";
import { timeAt } from "./clock.js";
import { sceneFor } from "./landmarks.jsx";
import { Logo, Track } from "./ui/art.jsx";
import { Bib, WindowNumber } from "./ui/bib.jsx";
import { Icon, WindArrow } from "./ui/icons.jsx";
import { RouteMap } from "./ui/map.jsx";
import { PickRoute, SavedRoute } from "./ui/routes.jsx";
import { wantsIntro } from "./ui/intro.jsx";
import { Thinking } from "./ui/thinking.jsx";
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
  // Each line drawn: { id, line, pixel, closed, path, name }. path is the best guess at the whole route up to and including this line.
  // A saved or popular route is one line that's already right, marked fixed
  const [strokes, setStrokes] = useState(() => read("wsr_drawing") || []), [begin, setBegin] = useState(null);
  const [back, setBack] = useState(false), [done, setDone] = useState(false), [live, setLive] = useState(0);
  const [mine, setSaved] = useState(readRoutes), [open, setOpen] = useState(null); // open: the saved or popular route on show. fresh: just drawn, so changes replace it
  const [view, setView] = useState("today"), [weather, setWeather] = useState(null), [problem, setProblem] = useState("");
  const [fit, setFit] = useState(() => strokes.length ? { path:strokes.findLast(s => s.path)?.path || strokes[0].line } : null), [clock, setClock] = useState(0), [tries, setTries] = useState(0);
  const unit = saved.tempUnit || "F", asking = useRef(false), results = useRef(null), [shows, setShows] = useState(0), [thinking, setThinking] = useState(null); // thinking: the runner is on screen, with this name under the words

  // The same light or dark look as the main page
  useEffect(() => {
    const at = { ...(place || NYC), tz:weather?.tz || (place || NYC).tz }, h = timeAt(new Date(), at.tz), sun = sunNow(new Date(), at);
    document.documentElement.dataset.theme = saved.theme === "dark" || (saved.theme !== "light" && (h < sun.sunrise || h >= sun.sunset)) ? "dark" : "light";
    document.documentElement.dataset.track = saved.track || "sunset";
  }, [place, weather, clock]);
  useEffect(() => { const t = setInterval(() => setClock(c => c + 1), 60000); return () => clearInterval(t); }, []);
  useEffect(() => write("wsr_drawing", done ? [] : strokes), [strokes, done]); // once finished it's in the saved routes

  // ─── The route ───
  // The best guess so far, then any lines drawn since, as they were drawn
  const known = strokes.findLastIndex(s => s.path);
  const drawn = useMemo(() => [...(strokes[known]?.path || []), ...strokes.slice(known + 1).flatMap(s => s.line)], [strokes]);
  const loop = isLoop(drawn), path = useMemo(() => back && !loop && drawn.length > 1 ? thereAndBack(drawn) : drawn, [drawn, back, loop]);
  const total = lengthOf(path), newest = strokes.at(-1), waiting = !!newest && !newest.path;
  const changed = () => { if (open && !open.fresh) setOpen(null); }; // a changed copy of a saved route becomes a new one
  const draw = (raw, { closed, pixel }) => {
    changed();
    closed = closed && lengthOf(drawn) + lengthOf(raw) > 0.3;
    if (closed) raw = [...raw, strokes[0]?.line[0] || raw[0]];
    setStrokes(s => [...s, { id:Date.now() + Math.random(), line:smooth(raw, Math.max(0.01, pixel * 8)), pixel, closed }]); // a point about every 8 dots on the screen
  };
  // Work out the streets and paths the whole drawing most likely means, each time a line is added, while you go on drawing
  useEffect(() => {
    if (!waiting || asking.current) return;
    asking.current = true;
    const fixed = strokes[0].fixed ? strokes[0].path : null, lines = strokes.slice(fixed ? 1 : 0).map(s => ({ path:s.line, pixel:s.pixel }));
    guessRoute(lines, { home:newest.closed ? (fixed || strokes[0].line)[0] : null, joined:!!fixed }).then(found => {
      asking.current = false;
      setStrokes(all => all.map(s => s.id === newest.id ? { ...s, name:found?.name, path:found ? [...(fixed || []), ...found.path] : strokes.flatMap(s => s.line) } : { ...s })); // nothing like it nearby: use the drawing
    });
  }, [strokes]);
  const undo = () => { if (strokes.length > 1) changed(); else setOpen(null); strokes.length ? setStrokes(s => s.slice(0, -1)) : setBegin(null); };
  const clear = () => { setStrokes([]); setBegin(null); setBack(false); setOpen(null); };
  const store = list => { setSaved(list); writeRoutes(list); };
  const keep = (id, name = newest.name || open?.name || (loop ? "My loop" : "My route")) => { const { route, list } = keepRoute(mine, { path:drawn, back:back && !loop, name, id }); store(list); setOpen({ ...route, fresh:true }); };
  const think = (name, then) => { setThinking(name); wantsIntro() ? setTimeout(then, 170) : then(); }; // the page changes once the runner's screen covers it
  const openRoute = r => think(r.name, () => {
    if (newest?.path && !open) store(keepRoute(mine, { path:drawn, back:back && !loop, name:newest.name || (loop ? "My loop" : "My route") }).list); // don't lose a drawing that isn't finished
    const path = pathOf(r);
    setStrokes([{ id:Date.now() + Math.random(), line:path, path, pixel:0.0022, closed:isLoop(path), fixed:true, name:r.name }]);
    setBegin(null); setBack(!!r.back); setOpen(r); setDone(true); setFit({ path }); setShows(n => n + 1);
  });
  const startOver = () => { clear(); setDone(false); setFit({ home:true }); scrollTo({ top:0, behavior:"smooth" }); };
  const finish = () => think(open && !open.fresh ? open.name : "", () => { setDone(true); setFit({ path:drawn }); });
  const change = () => { setDone(false); setFit({ path:drawn }); scrollTo({ top:0, behavior:"smooth" }); };
  const ended = done && !waiting;
  useEffect(() => { if (ended) results.current?.scrollIntoView({ behavior:thinking !== null ? "auto" : "smooth", block:"start" }); }, [ended, shows]);
  useEffect(() => { if (ended && drawn.length > 1 && (!open || open.fresh)) keep(open?.id); }, [ended]); // finishing a drawing saves it
  const pen = done || loop ? null : drawn.at(-1) || begin; // your location only centers the map: the run starts where you tap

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
  const ready = settled && !!(weather || problem);
  useEffect(() => { if (ready && thinking !== null) results.current?.scrollIntoView({ block:"start" }); }, [ready]); // a slow answer makes the page longer, so line it up again
  const picks = useMemo(() => Object.fromEntries(!settled || !weather ? [] : ["today", "tomorrow"].map(id => [id,
    pickRun(path, weather[id].hours, { pace, now:id === "today" ? timeAt(new Date(), weather.tz) : null, sunTimes:weather[id].sunTimes, daylightOnly:!!saved.daylightOnly, loop:loop && !open?.note })])), [settled, weather, path, pace, clock, open?.note]);
  const pick = picks[view], best = pick?.best;

  // Color the route by the wind you'd feel at the best time. Neighboring pieces that feel the same are joined
  const parts = useMemo(() => {
    if (!best) return path.length > 1 ? [{ path, feel:"calm" }] : [];
    const list = [];
    for (const s of best.steps) { const end = list.at(-1); if (end?.feel === s.feel) end.path.push(s.to); else list.push({ feel:s.feel, path:[s.from, s.to] }); }
    return back && !pick.loop ? list.filter((_, i) => list.slice(0, i + 1).reduce((n, p) => n + lengthOf(p.path), 0) <= total / 2 + 0.03) : list; // out and back is one line: show the way out
  }, [best, path, back]);

  // Places to run: our own list in a big city, or whatever the map shows nearby anywhere else
  const popular = useMemo(() => popularNear(place), [place]), [nearby, setNearby] = useState(null); // null: still looking
  useEffect(() => {
    setNearby(null);
    if (!place || popular?.close) return;
    const me = [place.lat, place.lon], kept = read("wsr_near");
    if (kept?.me && miles(kept.me, me) < 0.5 && Date.now() - kept.at < 7 * 86400000) { setNearby(kept.list); return; }
    let on = true;
    findNearby(me, list => { if (on) setNearby(list); }, () => !on)
      .then(list => { if (on) { setNearby(list); write("wsr_near", { me, at:Date.now(), list }); } })
      .catch(err => { console.warn("Looking for places nearby didn't work:", err.message); if (on) setNearby(n => n || []); });
    return () => { on = false; };
  }, [place]);
  const long = r => `About ${far(r.miles || lengthOf(pathOf(r)))}${r.near || (r.popular && !popular?.close) ? `, ${far(r.away)} away` : r.back ? ", there and back" : ""}`;
  const around = popular?.close ? popular.routes : nearby ? [...nearby, ...(popular?.routes || [])] : []; // nothing until the nearest ones are in, so the row doesn't shuffle
  const lists = { saved:mine, places:around, title:popular?.close ? `Popular in ${popular.city}` : "Near you", long, onOpen:openRoute, openId:open?.id,
    note:nearby ? "Nothing to suggest around here yet. Draw your own on the map." : "Looking for parks, tracks and trails" };
  const [moving, setMoving] = useState(false);
  const go = p => { if (place && miles([p.lat, p.lon], [place.lat, place.lon]) > 1) { clear(); setDone(false); setFit(null); setWeather(null); setAsked(null); } setPlace(p); write("wsr_loc", p); setMoving(false); scrollTo(0, 0); };
  if (!place || moving) return <div className="page"><Track /><Welcome onPlace={go} skip={place ? `Stay in ${place.name}` : undefined} onSkip={() => { place ? setMoving(false) : setPlace(NYC); }} onGrant={async (lat, lon) => go({ lat, lon, ...(await getLocationName(lat, lon)) })} /></div>;

  const minute = Math.max(5, Math.min(15, Math.floor(pace / 60))), second = Math.round(pace % 60 / 5) * 5 % 60;
  const words = best && directionWords(best, loop), gain = pick?.other ? best.score - pick.other.score : 0;
  return (
    <div className="page"><Track />
      {thinking !== null && <Thinking scene={sceneFor(place)} name={thinking || `About ${far(total)}`} ready={ready} onDone={() => setThinking(null)} />}
      <main className={"route" + (done ? "" : " opening")}>
        <header><div><Logo /><p>{place.name}<button onClick={() => setMoving(true)}>Change place</button></p></div></header>

        <section className={"mapcard" + (done ? " done" : "")}>
          <RouteMap center={place} count={strokes.length} parts={parts} start={best ? best.path[0] : path[0]} pen={pen} fit={fit} whole={drawn} onDraw={draw} onStart={!strokes.length && !done ? setBegin : null} onLength={setLive}
            hint={done || live || strokes.length ? "" : begin ? "Drag the yellow dot to draw" : "Tap where your run starts"} />
          <div className="over">
            {total + live > 0 && <p className="long"><b>About {far((back && !loop && live ? lengthOf(drawn) : total) + live)}</b>{live ? "Drawing" : done && open ? open.name : loop ? "Loop" : back ? "There and back" : "So far"}</p>}
            {best && best.w >= 5 && best.wd !== null && <p className="blow"><WindArrow from={best.wd} />{best.w} mph</p>}
          </div>
          <div className="tools">{done ? <><button className="tool" onClick={startOver}>New route</button><button className="main plain" onClick={change}>Change my route</button></> : <>
            <button className="tool" onClick={undo} disabled={!strokes.length && !begin}>Undo</button>
            <button className="tool" onClick={clear} disabled={!strokes.length && !begin}>Clear</button>
            <button className="main" onClick={finish} disabled={!strokes.length}>Find my best time</button></>}
          </div>
        </section>
        {best && best.w >= 5 && best.wd !== null && <p className="key"><span className="into">Into the wind</span><span className="side">From the side</span><span className="behind">Behind you</span></p>}
        {!done && <>
          {total > 0 && !loop ? <div className="tip row"><span>Run back the same way</span><button type="button" role="switch" aria-checked={back} aria-label="Run back the same way" className="switch" onClick={() => { changed(); setBack(!back); }}><i /></button></div>
            : <p className="tip">Tap a start, drag the dot, move the map, then finish</p>}
          <PickRoute {...lists} /></>}
        {done && <div ref={results} className="results">
          <div className="days" data-at={view}>{[["today", "Today"], ["tomorrow", "Tomorrow"]].map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}{picks[id] && <small>{picks[id].best ? `${clockText(picks[id].best.start)}, score ${picks[id].best.score}` : "No time left"}</small>}</button>)}</div>
          {problem ? <section className="card message"><h2>No forecast yet</h2><p>{problem}</p><button className="main" onClick={() => setTries(n => n + 1)}>Try again</button></section>
            : !weather || !settled ? <section className="card"><p>{waiting ? "Working out your route" : "Checking the weather along your route"}</p></section>
            : !best ? <section className="card message"><h2>No time left</h2><p>{view === "today" ? `This run doesn't fit before 11 PM${saved.daylightOnly ? " in daylight" : ""} today.` : "There isn't a start time that fits this run."}</p>{view === "today" && <button className="main" onClick={() => setView("tomorrow")}>See tomorrow</button>}</section>
            : <>
              <Bib title={best.score < 35 ? "Better to rest" : "Best for this route"} sub={day.label} sky={skyAt((best.start + best.end) / 2, day.sunTimes)} scene={sceneFor(place)} wet={best.p >= 50 && (best.snow ? "snow" : "rain")}>
                <WindowNumber start={best.start} end={Math.round(best.end * 60) / 60} />
                <div className="score"><div className={"badge " + quality(best.score)}><b>{best.score}</b><span>{scoreWord(best.score)}</span></div>
                  <p><b>Start at {clockText(best.start)}</b>About {far(total)} at {minute}:{String(second).padStart(2, "0")} per mile</p></div>
                <div className="tags four">
                  {[["temp", "Feels like", degrees(best.feels, unit)], [best.snow ? "snow" : "rain", best.snow ? "Snow" : "Rain", `${best.p ?? 0}%`], ["wind", "Wind", `${best.w} mph`], ["gust", "Gusts", best.gust === null ? "–" : `${best.gust} mph`]].map(([icon, name, value]) =>
                    <div key={name}><Icon n={icon} /><b>{value}</b><span>{name}</span></div>)}
                </div>
              </Bib>
              <section className="card dir">
                <svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="53" /><path d="M55 18 27 52h17v38h22V52h17Z" transform={`rotate(${words.facing} 55 55)`} /></svg>
                <div><h2>{words.headline}</h2><p>{words.detail}</p>
                  {open?.note && <p className="more">{open.note}</p>}
                  {pick.other && gain > 0 && <p className="more">The other way round scores {pick.other.score}.</p>}
                  {pick.other && gain === 0 && <p className="more">The other way round scores the same.</p>}</div>
              </section>
              {best.w >= 5 && <section className="card"><h2>Wind along the way</h2>
                <div className="split" role="img" aria-label={`Into the wind ${far(best.into)}, from the side ${far(best.side)}, behind you ${far(best.behind)}`}>{["into", "side", "behind"].map(k => best[k] > 0 && <i key={k} className={k} style={{ flexGrow:best[k] * 100 }} />)}</div>
                <ul className="miles">{[["into", "Into the wind"], ["side", "From the side"], ["behind", "Behind you"]].filter(([k]) => best[k] >= 0.05).map(([k, label]) => <li key={k}><span className={k}>{label}</span><b>{far(best[k])}</b></li>)}</ul></section>}
              <section className="card"><h2>Sun and light</h2><p>{light(best, day.sunTimes)}</p></section>
              {best.dealBreakers.length > 0 && <p className="note alone"><b>Careful:</b> {best.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}.</p>}
              {open && !open.popular && <SavedRoute key={open.id} route={open} kept={mine.some(r => r.id === open.id)} onKeep={() => keep(undefined, open.name)} onRemove={() => store(mine.filter(r => r.id !== open.id))}
                onRename={name => { const list = renameRoute(mine, open.id, name); store(list); setOpen({ ...open, name:list.find(r => r.id === open.id).name }); }} />}
              <section className="card pace"><h2>Your pace per mile</h2><div className="wheels">
                <Wheel label="Minutes a mile" options={MINUTES} value={minute} onChange={m => setPace(p => m * 60 + p % 60)} /><b>:</b>
                <Wheel label="Seconds" options={SECONDS} value={second} onChange={s => setPace(p => Math.floor(p / 60) * 60 + s)} />
                <span>Minutes</span><i /><span>Seconds</span></div></section>
            </>}
          <PickRoute {...lists} />
        </div>}
        {done && <footer><p>{open?.near ? "This place comes from map data, not from a list of where people run, so check that the way looks right to you. " : open?.popular ? "" : "The route is a best guess from your drawing. "}The distance is an estimate. The wind forecast covers the whole area, so it doesn't know about buildings that block it or streets in the shade.</p>
          {weather && <p>Weather by {weather.source === "Tomorrow.io" ? <a href="https://www.tomorrow.io/">Tomorrow.io</a> : <a href="https://open-meteo.com/">Open-Meteo.com</a>}</p>}
          <p>Map by <a href="https://openfreemap.org/">OpenFreeMap</a>, paths by <a href="https://valhalla.openstreetmap.de/">Valhalla and FOSSGIS</a>, both from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p></footer>}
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
