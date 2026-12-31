import { useEffect, useRef, useState } from "react";
import maplibre from "maplibre-gl"; // version 5: version 6 splits off a helper file that our build tool breaks
import "maplibre-gl/dist/maplibre-gl.css";
import { miles } from "../route.js";
import { pathsBy } from "../paths.js";
import { Icon } from "./icons.jsx";

const STYLE = "https://tiles.openfreemap.org/styles/liberty"; // free map pictures made from OpenStreetMap
const COLOR = ["match", ["get", "feel"], "into", "#d8342b", "behind", "#1f8f55", "side", "#f0a400", "#3b4fa8"];
const lines = list => ({ type:"FeatureCollection", features:list.map(({ path, ...properties }) => ({ type:"Feature", properties, geometry:{ type:"LineString", coordinates:path.map(([lat, lon]) => [lon, lat]) } })) });

// A small white arrow head, repeated along the route to show which way to run it
function arrowPicture() {
  const c = document.createElement("canvas"); c.width = c.height = 40;
  const g = c.getContext("2d"); g.strokeStyle = "#fff"; g.lineWidth = 7; g.lineCap = g.lineJoin = "round";
  g.beginPath(); g.moveTo(14, 9); g.lineTo(27, 20); g.lineTo(14, 31); g.stroke();
  return g.getImageData(0, 0, 40, 40);
}

const EDGE = 44, CLOSE = 30; // pixels: how near the edge the map starts to slide, and how near the start a loop closes

/* The map. There are no modes: drag the yellow dot to draw, drag anywhere else to move the map, and two fingers always zoom.
   parts: [{ path, feel }] to show, start: where the run begins, pen: where the yellow dot is, or null to hide it
   onDraw(points, { closed, pixel }): a finished line, onStart(point): a tap to begin somewhere else, onLength(miles): while drawing
   fit: { path } to bring into view, or { home:true } to go back to where you are, count: how many lines are drawn, hint: what to do next */
export function RouteMap({ wait, center, count, parts, start, pen, fit, whole, hint, onDraw, onStart, onLength }) {
  const box = useRef(null), map = useRef(null), dot = useRef(null), handle = useRef(null), latest = useRef({}), busy = useRef(false), had = useRef(count);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [lost, setLost] = useState(false);
  latest.current = { start, pen, onDraw, onStart, onLength };

  useEffect(() => {
    if (wait) return;
    let m;
    try { m = new maplibre.Map({ container:box.current, style:STYLE, center:[center.lon, center.lat], zoom:14, attributionControl:{ compact:true, customAttribution:`Paths by ${pathsBy()[0]}` }, pitchWithRotate:false, dragRotate:false, maxPitch:0,
      cooperativeGestures:!onDraw }); } // a map that's only for looking at takes two fingers to move, so a swipe over it scrolls the page
    catch (err) { console.warn(err); setFailed(true); return; }
    map.current = m;
    m.touchZoomRotate.disableRotation();
    // A swipe up from the very bottom of the screen is meant for the phone, not the map
    const edge = e => { if (e.touches.length === 1 && e.touches[0].clientY > innerHeight - 28) e.stopPropagation(); };
    box.current.addEventListener("touchstart", edge, { capture:true, passive:true });
    let loaded = false;
    m.once("style.load", () => { // shop and bus stop signs only get in the way of a route
      for (const { id } of m.getStyle().layers) if (id.startsWith("poi_") && !/park/.test(id)) m.setLayoutProperty(id, "visibility", "none");
    });
    m.on("load", () => {
      loaded = true;
      for (const id of ["route", "pencil"]) m.addSource(id, { type:"geojson", data:lines([]) });
      const round = { "line-cap":"round", "line-join":"round" };
      m.addLayer({ id:"edge", type:"line", source:"route", layout:round, paint:{ "line-color":"#fff", "line-width":11 } });
      m.addLayer({ id:"route", type:"line", source:"route", layout:round, paint:{ "line-color":COLOR, "line-width":7 } });
      m.addImage("ahead", arrowPicture(), { pixelRatio:2.4 });
      m.addLayer({ id:"arrows", type:"symbol", source:"route", layout:{ "symbol-placement":"line", "symbol-spacing":70, "icon-image":"ahead", "icon-size":0.8, "icon-allow-overlap":true, "icon-ignore-placement":true } });
      m.addLayer({ id:"pencil", type:"line", source:"pencil", layout:round, paint:{ "line-color":"#0f1a3a", "line-width":6, "line-opacity":0.75 } });
      setTimeout(() => box.current?.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show"), 5000); // fold the credits into the i button
      setReady(true);
    });
    m.on("error", e => { console.warn(e.error?.message || e); if (!loaded) setFailed(true); });
    const look = () => { // is the yellow dot out of sight?
      if (!box.current) return; // the map is closing
      const { pen } = latest.current, { clientWidth:w, clientHeight:h } = box.current, q = pen && m.project([pen[1], pen[0]]);
      setLost(!!q && !line && (q.x < 0 || q.y < 0 || q.x > w || q.y > h));
    };
    m.on("moveend", look); m.on("resize", look);
    m.on("click", e => latest.current.onStart?.([e.lngLat.lat, e.lngLat.lng]));

    // The yellow dot. It stays one and the same element, because a phone stops sending touches when the element under the finger goes away
    const el = document.createElement("div"); el.className = "pen"; el.innerHTML = "<i></i>"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "Drag to draw your route");
    handle.current = new maplibre.Marker({ element:el });
    let line = null, at = null, finger = null, frame = 0, long = 0;
    const show = () => m.getSource("pencil")?.setData(lines(line && line.length > 1 ? [{ path:line }] : []));
    const add = () => { // the spot on the map under the finger
      const { lat, lng } = m.unproject(at), last = line.at(-1);
      if (!last || Math.hypot(...["x", "y"].map(k => m.project([last[1], last[0]])[k] - at[k === "x" ? 0 : 1])) >= 4) { if (last) long += miles(last, [lat, lng]); line.push([lat, lng]); latest.current.onLength?.(long); }
      handle.current.setLngLat([lng, lat]); show();
    };
    let before = 0;
    const slide = now => { // near the edge the map moves along, so one line can go on as far as you like
      if (!line) return;
      const { clientWidth:w, clientHeight:h } = box.current, push = (v, size) => v < EDGE ? (v - EDGE) / EDGE : v > size - EDGE ? (v - size + EDGE) / EDGE : 0;
      const x = push(at[0], w), y = push(at[1], h);
      const step = Math.min(50, now - before) * 0.26; before = now; // the same speed on every phone
      if (moved && (x || y)) { m.panBy([x * step, y * step], { duration:0 }); add(); }
      frame = requestAnimationFrame(slide);
    };
    let moved = false, from = null;
    const place = e => { const r = box.current.getBoundingClientRect(); return [Math.max(0, Math.min(r.width, e.clientX - r.left)), Math.max(0, Math.min(r.height, e.clientY - r.top))]; };
    const end = keep => {
      cancelAnimationFrame(frame); const done = line; line = null; finger = null; busy.current = false; el.classList.remove("on"); show(); latest.current.onLength?.(0);
      const { start, pen, onDraw } = latest.current;
      if (keep && moved && done.length > 3) {
        const tip = m.project([done.at(-1)[1], done.at(-1)[0]]), home = start && m.project([start[1], start[0]]);
        const pixel = miles([m.unproject([0, 0]).lat, m.unproject([0, 0]).lng], [m.unproject([100, 0]).lat, m.unproject([100, 0]).lng]) / 100;
        onDraw(done, { closed:!!home && Math.hypot(tip.x - home.x, tip.y - home.y) < CLOSE, pixel });
      } else if (pen) handle.current.setLngLat([pen[1], pen[0]]);
    };
    const down = e => {
      e.preventDefault(); e.stopPropagation();
      if (!loaded || (e.pointerType === "mouse" && e.button)) return;
      if (finger !== null && !e.isPrimary) return;
      const { pen } = latest.current; if (!pen) return;
      m.stop(); finger = e.pointerId; busy.current = true; moved = false; long = 0; at = from = place(e); line = [pen]; el.classList.add("on"); before = performance.now();
      try { el.setPointerCapture(finger); } catch {}
      frame = requestAnimationFrame(slide);
    };
    const move = e => { if (!line || e.pointerId !== finger) return; at = place(e); if (!moved && Math.hypot(at[0] - from[0], at[1] - from[1]) < 6) return; moved = true; add(); };
    const up = e => { if (e.pointerId === finger) end(true); }, stop = e => { if (e.pointerId === finger) end(false); };
    const second = e => { if (line && e.pointerId !== finger) end(false); }; // another finger: they want to zoom, not draw
    // Keep the map from moving along with the dot
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "click", "dblclick"]) el.addEventListener(type, e => { e.stopPropagation(); if (type === "touchstart" || type === "touchmove") e.preventDefault(); }, { passive:false });
    el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", stop); box.current.addEventListener("pointerdown", second);
    return () => { cancelAnimationFrame(frame); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", stop); m.remove(); map.current = null; };
  }, [wait]);

  useEffect(() => { if (ready) map.current.getSource("route").setData(lines(parts)); }, [parts, ready]);
  useEffect(() => {
    if (!ready) return;
    dot.current?.remove(); dot.current = null;
    if (start) { const el = document.createElement("div"); el.className = "startdot"; el.textContent = "Start"; dot.current = new maplibre.Marker({ element:el, anchor:"bottom", offset:[0, -9] }).setLngLat([start[1], start[0]]).addTo(map.current); }
  }, [start?.[0], start?.[1], ready]);
  useEffect(() => { // put the yellow dot at the end of the route, and bring it in from the edge so there's room to go on
    const fewer = count < had.current; had.current = count;
    if (!ready || busy.current) return;
    if (!pen) { handle.current.remove(); setLost(false); return; }
    handle.current.setLngLat([pen[1], pen[0]]).addTo(map.current);
    const { x, y } = map.current.project([pen[1], pen[0]]), { clientWidth:w, clientHeight:h } = box.current;
    const near = x < 80 || y < 80 || x > w - 80 || y > h - 80, seen = x > -60 && y > -60 && x < w + 60 && y < h + 60;
    if (near && (fewer || (count && seen))) toDot();
  }, [pen?.[0], pen?.[1], count, ready]);
  const toDot = () => map.current.easeTo({ center:[pen[1], pen[0]], duration:500 });
  const showAll = path => {
    if (!path?.length) return;
    const b = path.reduce((b, [lat, lon]) => b.extend([lon, lat]), new maplibre.LngLatBounds());
    map.current.fitBounds(b, { padding:{ top:78, bottom:(map.current.getContainer().querySelector(".maplibregl-ctrl-attrib")?.offsetHeight || 20) + 30, left:46, right:64 }, maxZoom:15, duration:600 });
  };
  useEffect(() => { if (ready && fit) { map.current.resize(); if (fit.home) map.current.jumpTo({ center:[center.lon, center.lat], zoom:14 }); else showAll(fit.path); } }, [fit, ready]);
  useEffect(() => { if (map.current) map.current.jumpTo({ center:[center.lon, center.lat] }); }, [center.lat, center.lon]);

  return <div className="map"><div ref={box} className="canvas" />
    {ready && <div className="zoom">
      <button aria-label="Zoom in" onClick={() => map.current.zoomIn()}><Icon n="plus" s={24} /></button>
      <button aria-label="Zoom out" onClick={() => map.current.zoomOut()}><Icon n="minus" s={24} /></button>
      {whole?.length > 1 && <button aria-label="Show the whole route" onClick={() => showAll(whole)}><svg className="i" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg></button>}
    </div>}
    {lost && pen && <button className="back" onClick={toDot}><i />Back to the yellow dot</button>}
    {hint && !lost && !failed && <p className="back hint"><i />{hint}</p>}
    {failed && <p className="mapnote">The map didn't load. Check your connection and open the page again.</p>}</div>;
}
