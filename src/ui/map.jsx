import { useEffect, useRef, useState } from "react";
import maplibre from "maplibre-gl"; // version 5: version 6 splits off a helper file that our build tool breaks
import "maplibre-gl/dist/maplibre-gl.css";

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

/* The map. While drawing is on, one finger draws and two fingers still zoom.
   parts: [{ path, feel }] to color in, start: where the run begins, onDraw(points): a finished line */
export function RouteMap({ center, drawing, parts, start, fit, onDraw }) {
  const box = useRef(null), map = useRef(null), latest = useRef({}), dot = useRef(null);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  latest.current = { drawing, onDraw };

  useEffect(() => {
    let m;
    try { m = new maplibre.Map({ container:box.current, style:STYLE, center:[center.lon, center.lat], zoom:14, attributionControl:{ compact:true }, pitchWithRotate:false, dragRotate:false, maxPitch:0 }); }
    catch (err) { console.warn(err); setFailed(true); return; }
    map.current = m;
    m.touchZoomRotate.disableRotation();
    let loaded = false;
    m.on("load", () => {
      loaded = true;
      // Shop and bus stop signs only get in the way of a route
      for (const { id } of m.getStyle().layers) if (id.startsWith("poi_") && !/park/.test(id)) m.setLayoutProperty(id, "visibility", "none");
      for (const id of ["route", "pencil"]) m.addSource(id, { type:"geojson", data:lines([]) });
      const round = { "line-cap":"round", "line-join":"round" };
      m.addLayer({ id:"edge", type:"line", source:"route", layout:round, paint:{ "line-color":"#fff", "line-width":11 } });
      m.addLayer({ id:"route", type:"line", source:"route", layout:round, paint:{ "line-color":COLOR, "line-width":7 } });
      m.addImage("ahead", arrowPicture(), { pixelRatio:2.4 });
      m.addLayer({ id:"arrows", type:"symbol", source:"route", layout:{ "symbol-placement":"line", "symbol-spacing":70, "icon-image":"ahead", "icon-size":0.8, "icon-allow-overlap":true, "icon-ignore-placement":true } });
      m.addLayer({ id:"pencil", type:"line", source:"pencil", layout:round, paint:{ "line-color":"#0f1a3a", "line-width":5, "line-opacity":0.75 } });
      setTimeout(() => box.current?.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show"), 5000); // fold the credits into the i button
      setReady(true);
    });
    m.on("error", e => { console.warn(e.error?.message || e); if (!loaded) setFailed(true); });

    // Drawing with a finger or a mouse
    const el = m.getCanvasContainer(); let line = null, at = null; const fingers = new Set();
    const place = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const show = () => m.getSource("pencil")?.setData(lines(line && line.length > 1 ? [{ path:line }] : []));
    const add = p => { const { lat, lng } = m.unproject(p); line.push([lat, lng]); at = p; };
    const down = e => {
      fingers.add(e.pointerId);
      if (!latest.current.drawing || !loaded) return;
      if (fingers.size > 1) { line = null; show(); return; } // a second finger means zoom, not draw
      if (e.pointerType === "mouse" && e.button) return;
      if (e.target.closest?.("button, a, .maplibregl-ctrl")) return;
      line = []; add(place(e));
    };
    const move = e => { if (!line) return; const p = place(e); if (Math.hypot(p[0] - at[0], p[1] - at[1]) >= 4) { add(p); show(); } };
    const up = e => { fingers.delete(e.pointerId); if (!line) return; const done = line; line = null; if (done.length > 5) latest.current.onDraw(done); show(); };
    const stop = e => { fingers.delete(e.pointerId); line = null; show(); };
    el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", stop);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", stop); m.remove(); map.current = null; };
  }, []);

  useEffect(() => { const m = map.current; if (!m) return; drawing ? m.dragPan.disable() : m.dragPan.enable(); }, [drawing, ready]);
  useEffect(() => { if (ready) map.current.getSource("route").setData(lines(parts)); }, [parts, ready]);
  useEffect(() => {
    if (!ready) return;
    dot.current?.remove(); dot.current = null;
    if (start) { const el = document.createElement("div"); el.className = "startdot"; el.textContent = "Start"; dot.current = new maplibre.Marker({ element:el, anchor:"bottom", offset:[0, -9] }).setLngLat([start[1], start[0]]).addTo(map.current); }
  }, [start?.[0], start?.[1], ready]);
  useEffect(() => { // show the whole route after a line is added
    if (!ready || !fit?.length) return;
    const b = fit.reduce((b, [lat, lon]) => b.extend([lon, lat]), new maplibre.LngLatBounds());
    map.current.fitBounds(b, { padding:{ top:70, bottom:50, left:46, right:46 }, maxZoom:16, duration:600 });
  }, [fit, ready]);
  useEffect(() => { if (map.current) map.current.jumpTo({ center:[center.lon, center.lat] }); }, [center.lat, center.lon]);

  return <div className={"map" + (drawing ? " drawing" : "")}><div ref={box} className="canvas" />
    {failed && <p className="mapnote">The map didn't load. Check your connection and open the page again.</p>}</div>;
}
