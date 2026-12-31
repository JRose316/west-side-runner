import { useEffect, useMemo, useRef, useState } from "react";
import { clockText, compassWord, degrees, scoreWord } from "../run.js";
import { DEAL_BREAKERS } from "../scoring.js";
import { directionWords, isLoop, lengthOf, miles, pickRun, smooth, thereAndBack } from "../route.js";
import { guessRoute, pathsBy } from "../paths.js";
import { popularNear } from "../popular.js";
import { findNearby } from "../nearby.js";
import { keepRoute, pathOf, readRoutes, renameRoute, writeRoutes } from "../saved.js";
import { skyAt } from "../sky.js";
import { timeAt } from "../clock.js";
import { sceneFor } from "../landmarks.jsx";
import { Bib, WindowNumber } from "./bib.jsx";
import { Icon, WindArrow } from "./icons.jsx";
import { wantsIntro } from "./intro.jsx";
import { Wear } from "./kit.jsx";
import { RouteMap } from "./map.jsx";
import { PickRoute, SavedRoute } from "./routes.jsx";
import { far } from "./strip.jsx";
import "../route.css";
export { Thinking } from "./thinking.jsx";

/* Everything about routes that needs the map. It's one separate download, so the main page opens as fast as before */
const read = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
const quality = s => s >= 65 ? "" : s >= 45 ? "fair" : "bad";

/* Draw a route, or tap one. wait: don't start the map yet. edit: the route to change, or null. onThink(name): an answer is on its way. onPick(route): here's the route */
export function Picker({ wait, place, edit, onThink, onPick }) {
  // Each line drawn: { id, line, pixel, closed, path, name, rough }. rough: the guess could be better, 2 if it's clearly off. path is the best guess at the whole route up to and including this line.
  // A saved or popular route is one line that's already right, marked fixed
  const [strokes, setStrokes] = useState(() => edit ? [{ id:1, line:pathOf(edit), path:pathOf(edit), pixel:0.0022, closed:isLoop(pathOf(edit)), fixed:true, name:edit.name }] : read("wsr_drawing") || []), [begin, setBegin] = useState(null);
  const [back, setBack] = useState(!!edit?.back), [done, setDone] = useState(false), [live, setLive] = useState(0);
  const [mine, setSaved] = useState(readRoutes), [open, setOpen] = useState(edit); // open: the saved or popular route on show. fresh: just drawn, so changes replace it
  const [fit, setFit] = useState(() => strokes.length ? { path:strokes.findLast(s => s.path)?.path || strokes[0].line } : null), asking = useRef(false), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } write("wsr_drawing", done ? [] : strokes); }, [strokes, done]); // once finished it's in the saved routes

  // The best guess so far, then any lines drawn since, as they were drawn
  const known = strokes.findLastIndex(s => s.path);
  const drawn = useMemo(() => [...(strokes[known]?.path || []), ...strokes.slice(known + 1).flatMap(s => s.line)], [strokes]);
  const loop = isLoop(drawn), path = useMemo(() => back && !loop && drawn.length > 1 ? thereAndBack(drawn) : drawn, [drawn, back, loop]);
  const total = lengthOf(path), newest = strokes.at(-1);
  const changed = () => { if (open && !open.fresh) setOpen(null); }; // a changed copy of a saved route becomes a new one
  const draw = (raw, { closed, pixel }) => {
    changed();
    closed = closed && lengthOf(drawn) + lengthOf(raw) > 0.3;
    if (closed) raw = [...raw, strokes[0]?.line[0] || raw[0]];
    setStrokes(s => [...s, { id:Date.now() + Math.random(), line:smooth(raw, Math.max(0.01, pixel * 8)), pixel, closed }]); // a point about every 8 dots on the screen
  };
  // Work out the streets and paths the whole drawing most likely means, each time a line is added, while you go on drawing.
  // Each line gets one quick guess. A rough one is improved when you finish, or as soon as you pause if it's clearly off (it went into the water,
  // or found nothing), and not after every line, because every request counts
  const waiting = !!newest && (!newest.path || (done && !!newest.rough)), moving = live > 0;
  useEffect(() => {
    if (!newest || (newest.path && !newest.rough) || asking.current || (newest.path && !done && (moving || newest.rough < 2))) return;
    const quick = !newest.path, fixed = strokes[0].fixed ? strokes[0].path : null, lines = strokes.slice(fixed ? 1 : 0).map(s => ({ path:s.line, pixel:s.pixel }));
    const t = setTimeout(() => {
      asking.current = true;
      guessRoute(lines, { home:newest.closed ? (fixed || strokes[0].line)[0] : null, joined:!!fixed, quick }).then(found => {
        asking.current = false;
        setStrokes(all => all.map(s => s.id === newest.id ? { ...s, name:found?.name, rough:!quick || found?.good ? 0 : !found || found.wet ? 2 : 1, path:found ? [...(fixed || []), ...found.path] : strokes.flatMap(s => s.line) } : { ...s })); // nothing like it nearby: use the drawing
      });
    }, quick || done ? 0 : 2500);
    return () => clearTimeout(t);
  }, [strokes, moving, done]);
  const undo = () => { if (strokes.length > 1) changed(); else setOpen(null); strokes.length ? setStrokes(s => s.slice(0, -1)) : setBegin(null); };
  const clear = () => { setStrokes([]); setBegin(null); setBack(false); setOpen(null); };
  const store = list => { setSaved(list); writeRoutes(list); };
  const named = newest?.name || open?.name || (loop ? "My loop" : "My route");
  const think = (name, then) => { onThink(name); wantsIntro() ? setTimeout(then, 170) : then(); }; // the page changes once the runner's screen covers it
  const openRoute = r => think(r.name, () => {
    if (newest?.path && !open) store(keepRoute(mine, { path:drawn, back:back && !loop, name:named }).list); // don't lose a drawing that isn't finished
    write("wsr_drawing", []); onPick({ ...r, miles:r.miles || lengthOf(pathOf(r)) * (r.back ? 2 : 1) });
  });
  const finish = () => think(open && !open.fresh ? open.name : "", () => setDone(true));
  useEffect(() => { // finishing a drawing saves it
    if (!done || waiting || drawn.length < 2) return;
    if (open && !open.fresh) { onPick(open); return; }
    const { route, list } = keepRoute(mine, { path:drawn, back:back && !loop, name:named, id:open?.id }); store(list); onPick({ ...route, fresh:true });
  }, [done, waiting]);
  const pen = done || loop ? null : drawn.at(-1) || begin; // your location only centers the map: the run starts where you tap
  const parts = useMemo(() => path.length > 1 ? [{ path, feel:"calm" }] : [], [path]);

  // Places to run: our own list in a big city, or whatever the map shows nearby anywhere else
  const popular = useMemo(() => popularNear(place), [place]), [nearby, setNearby] = useState(null); // null: still looking
  useEffect(() => {
    setNearby(null);
    if (!place || popular?.close) return;
    const me = [place.lat, place.lon], kept = read("wsr_near");
    if (kept?.me && miles(kept.me, me) < 0.5 && Date.now() - kept.at < 30 * 86400000) { setNearby(kept.list); return; }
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
  return <main className="route opening">
    <section className="mapcard">
      <RouteMap wait={wait} center={place} count={strokes.length} parts={parts} start={path[0]} pen={pen} fit={fit} whole={drawn} onDraw={draw} onStart={!strokes.length && !done ? setBegin : null} onLength={setLive}
        hint={done || live || strokes.length ? "" : begin ? "Drag the yellow dot to draw" : "Tap where your run starts"} />
      <div className="over">
        {total + live > 0 && <p className="long"><b>About {far((back && !loop && live ? lengthOf(drawn) : total) + live)}</b>{live ? "Drawing" : open && !open.fresh ? open.name : loop ? "Loop" : back ? "There and back" : "So far"}</p>}
      </div>
      <div className="tools">
        <button className="tool" onClick={undo} disabled={!strokes.length && !begin}>Undo</button>
        <button className="tool" onClick={clear} disabled={!strokes.length && !begin}>Clear</button>
        <button className="main" onClick={finish} disabled={!strokes.length}>Find my best time</button>
      </div>
    </section>
    {!done && <>
      {total > 0 && !loop ? <div className="tip row"><span>Run back the same way</span><button type="button" role="switch" aria-checked={back} aria-label="Run back the same way" className="switch" onClick={() => { changed(); setBack(!back); }}><i /></button></div>
        : <p className="tip">Tap a start, drag the dot, move the map, then finish</p>}
      <PickRoute {...lists} /></>}
  </main>;
}

/* The main page once a route is picked. strip: the bottom of the bib. weather: null while it loads. end: the page's own last lines */
export function RouteDay({ route, view, weather, problem, location, settings, strip, end, onAgain, onTomorrow, onRoute }) {
  const [mine, setSaved] = useState(readRoutes), store = list => { setSaved(list); writeRoutes(list); }, unit = settings.tempUnit || "F", pace = settings.pace;
  const drawn = useMemo(() => pathOf(route), [route.line]), loop = isLoop(drawn), back = !!route.back && !loop, path = useMemo(() => back ? thereAndBack(drawn) : drawn, [drawn, back]), total = lengthOf(path), open = route;
  const day = weather?.[view], now = view === "today" && weather ? Math.floor(timeAt(new Date(), weather.tz) * 60) / 60 : null;
  const pick = useMemo(() => day && pickRun(path, day.hours, { pace, now, sunTimes:day.sunTimes, daylightOnly:!!settings.daylightOnly, loop:loop && !route.note }), [day, path, pace, now, settings.daylightOnly, route.note]), best = pick?.best;
  // Color the route by the wind you'd feel at the best time. Neighboring pieces that feel the same are joined
  const parts = useMemo(() => {
    if (!best) return path.length > 1 ? [{ path, feel:"calm" }] : [];
    const list = [];
    for (const s of best.steps) { const end = list.at(-1); if (end?.feel === s.feel) end.path.push(s.to); else list.push({ feel:s.feel, path:[s.from, s.to] }); }
    return back && !pick.loop ? list.filter((_, i) => list.slice(0, i + 1).reduce((n, p) => n + lengthOf(p.path), 0) <= total / 2 + 0.03) : list; // out and back is one line: show the way out
  }, [best, path, back]);

  const fit = useMemo(() => ({ path:drawn }), [drawn]), minute = Math.floor(pace / 60), second = pace % 60;
  if (!best) return <><section className="card message">{problem ? <><h2>No forecast yet</h2><p>{problem}</p><button className="main" onClick={onAgain}>Try again</button></>
    : !day ? <p>Checking the weather along your route</p>
    : <><h2>No time left</h2><p>{view === "today" ? `This run doesn't fit before 11 PM${settings.daylightOnly ? " in daylight" : ""} today.` : "There isn't a start time that fits this run."}</p>{view === "today" && <button className="main" onClick={onTomorrow}>See tomorrow</button>}</>}</section>{strip}{end}</>;
  const words = directionWords(best, loop), gain = pick.other ? best.score - pick.other.score : 0, windy = best.w >= 5 && best.wd !== null, blows = best.wd !== null && best.w > 0;
  return <div className="route">
    <Bib title={best.score < 35 ? "Better to rest" : "Best for this route"} sub={day.label} sky={skyAt((best.start + best.end) / 2, day.sunTimes)} scene={sceneFor(location)} wet={best.p >= 50 && (best.snow ? "snow" : "rain")}>
      <WindowNumber start={best.start} end={Math.round(best.end * 60) / 60} />
      <div className="score"><div className={"badge " + quality(best.score)}><b>{best.score}</b><span>{scoreWord(best.score)}</span></div>
        <p><b>Start at {clockText(best.start)}</b>About {far(total)} at {minute}:{String(second).padStart(2, "0")} per mile</p></div>
      <div className={"tags" + (blows ? " blows" : "")}>
        {[["temp", "Feels like", degrees(best.feels, unit)], [best.snow ? "snow" : "rain", best.snow ? "Snow" : "Rain", `${best.p ?? 0}%`], ["wind", "Wind", `${best.w} mph`], ["gust", "Gusts", best.gust === null ? "–" : `${best.gust} mph`], ["dew", "Dew point", best.dew === null ? "–" : degrees(best.dew, unit)]].map(([icon, name, value]) =>
          <div key={name}><span className="icons"><Icon n={icon} />{blows && (icon === "wind" || icon === "gust") && <WindArrow from={best.wd} />}</span><b>{value}</b><span>{name}</span></div>)}
        {blows && <p>From the {compassWord(best.wd)}</p>}
      </div>
    </Bib>
    {strip}
    <section className="mapcard done"><RouteMap center={location} count={1} parts={parts} start={best.path[0]} pen={null} fit={fit} whole={drawn} onLength={() => {}} hint="" /></section>
    {windy && <p className="key"><span className="into">Into the wind</span><span className="side">From the side</span><span className="behind">Behind you</span></p>}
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
    <Wear best={best} unit={unit} />
    {!open.popular && !open.near && <SavedRoute key={open.id} route={open} kept={mine.some(r => r.id === open.id)} onKeep={() => store(keepRoute(mine, { path:drawn, back, name:open.name }).list)} onRemove={() => store(mine.filter(r => r.id !== open.id))}
      onRename={name => { const list = renameRoute(mine, open.id, name); store(list); onRoute({ ...open, name:list.find(r => r.id === open.id).name }); }} />}
    <footer className="about"><p>{open.near ? "This place comes from map data, not from a list of where people run, so check that the way looks right to you. " : open.popular ? "" : "The route is a best guess from your drawing. "}The distance is an estimate. The wind forecast covers the whole area, so it doesn't know about buildings that block it or streets in the shade.</p>
      <p>Map by <a href="https://openfreemap.org/">OpenFreeMap</a>, paths by <a href={pathsBy()[1]}>{pathsBy()[0]}</a>, both from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p></footer>
    {end}
  </div>;
}

function light(run, { sunrise, sunset }) {
  const dark = run.start < sunrise - 0.4 || run.end > sunset + 0.4;
  const glare = run.glare > 0.05 ? `Low sun will be in your eyes for about ${far(Math.max(0.1, run.glare))}, so take sunglasses or a cap.` : "";
  if (dark && !glare) return run.start >= sunset || run.end <= sunrise ? "It'll be dark for this run, so wear something bright." : "Part of this run is in the dark, so wear something bright.";
  return [glare || "No low sun in your eyes at this time.", dark && "Part of the run is in the dark, so wear something bright."].filter(Boolean).join(" ");
}
