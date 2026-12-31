import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Track } from "./art.jsx";
import { Icon } from "./icons.jsx";
import { wantsIntro } from "./intro.jsx";
import { keepRoute, pathOf, readRoutes, renameRoute, savedCopy, writeRoutes } from "../saved.js";

/* The tear-off strip along the bottom of the bib, and the sheet it opens. The map itself is a separate download (routekit.jsx) */
export const Way = ({ s = 27 }) => <svg className="i" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.500" cy="18.500" r="2.600" /><circle cx="18.500" cy="5.500" r="2.600" /><path d="M8.200 18.500H16a3.400 3.400 0 0 0 0-6.800H8.500a3.100 3.100 0 0 1 0-6.200h7.300" /></svg>;
const Words = () => <><Way /><span><b>Pick a route</b>Get the exact time to start it</span></>;
export const far = d => `${d.toFixed(d < 9.95 ? 1 : 0)} ${d.toFixed(1) === "1.0" ? "mile" : "miles"}`;

// The torn edge: little teeth along the top of the strip, and the same ones left behind on the bib
const TEETH = 40, tooth = i => `${(i / TEETH * 100).toFixed(2)}% ${i % 2 ? "0px" : "5px"}`, edge = Array.from({ length:TEETH + 1 }, (_, i) => tooth(i));
const TOP = `polygon(${edge.join(",")},100% 100%,0 100%)`, LEFT = `polygon(0 0,100% 0,${[...edge].reverse().join(",")})`;

const Pen = () => <svg className="i" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.200-4.600L16.500 4.100l3.400 3.400L8.600 18.800Z" /></svg>;
const Mark = ({ full }) => <svg className="i" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" style={full ? { fill:"currentColor" } : undefined}><path d="M6.500 4h11v16.500L12 16.300 6.500 20.500Z" /></svg>;

/* A few choices that drop down from the strip, or up if there's no room below. items: [[icon, words, what it does]] */
function Menu({ items, onClose }) {
  const el = useRef(null), [up, setUp] = useState(false);
  useLayoutEffect(() => { setUp(el.current.getBoundingClientRect().bottom > (window.visualViewport?.height || innerHeight) - 8); el.current.querySelector("button").focus({ preventScroll:true }); }, []);
  useEffect(() => {
    const out = e => { if (!el.current?.contains(e.target) && !e.target.closest?.("[aria-expanded=true]")) onClose(); }, key = e => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); };
  }, []);
  return <div className={"stripmenu" + (up ? " up" : "")} role="menu" ref={el}>{items.map(([icon, words, act]) => <button key={words} type="button" role="menuitem" onClick={() => { onClose(); act(); }}>{icon}{words}</button>)}</div>;
}

/* The strip once a route is picked: its name, Save, and a small menu with the rest. Save asks for a name. On a saved route the same button renames or removes it */
function Picked({ route, onOpen, onClear, onRoute }) {
  const [mine, setMine] = useState(readRoutes), [name, setName] = useState(null), [menu, setMenu] = useState(null), kept = savedCopy(mine, route), called = kept?.name || route.name;
  const store = list => { setMine(list); writeRoutes(list); setName(null); };
  const done = e => {
    e.preventDefault();
    if (!name.trim()) return;
    const { route:r, list } = kept ? { route:kept, list:mine } : keepRoute(mine, { path:pathOf(route), back:!!route.back, name:route.name, id:route.id, note:route.note, from:route.from || (route.near ? "near" : route.popular ? "popular" : undefined) });
    const named = name.trim() === r.name ? list : renameRoute(list, r.id, name); store(named);
    if (route.fresh) try { localStorage.removeItem("wsr_drawing"); } catch {}
    onRoute({ ...route, ...(route.fresh && { id:r.id }), name:named.find(x => x.id === r.id).name });
  };
  if (name !== null) return <form className="strip on" onSubmit={done}><input aria-label="Name of this route" value={name} maxLength={40} autoComplete="off" enterKeyHint="done" onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} />
    <button className="wide" disabled={!name.trim()}>{kept ? "Save name" : "Save route"}</button><button type="button" aria-label="Cancel" onClick={() => setName(null)}><Icon n="close" s={20} /></button></form>;
  const toggle = which => setMenu(m => m === which ? null : which), rename = () => setName(called);
  return <><div className="strip on"><Way /><span className={called.length > 24 ? "lengthy" : undefined}><b>{called}</b><small>About {far(route.miles)}{route.back ? ", there and back" : ""}</small></span>
    {kept ? <button className="wide" aria-haspopup="menu" aria-expanded={menu === "saved"} onClick={() => toggle("saved")}><Mark full />Saved</button> : <button className="wide" onClick={() => { setMenu(null); rename(); }}><Mark />Save</button>}
    <button aria-label="Change or clear the route" aria-haspopup="menu" aria-expanded={menu === "more"} onClick={() => toggle("more")}><svg className="i" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" style={{ strokeWidth:3.6 }} /></svg></button></div>
    {menu && <Menu key={menu} onClose={() => setMenu(null)} items={menu === "saved" ? [[<Pen />, "Rename", rename], [<Icon n="close" s={20} />, "Remove from saved", () => store(mine.filter(r => r !== kept))]] : [[<Pen />, "Change route", () => onOpen(null)], [<Icon n="close" s={20} />, "Clear route", onClear]]} />}</>;
}

/* route: the one picked, or null. gone: it's been torn off, so only the edge is left */
export function Strip({ route, gone, onOpen, onClear, onRoute }) {
  const el = useRef(null);
  return <div className={"tear" + (gone ? " gone" : "")}>{gone && <i style={{ clipPath:LEFT }} />}
    {route ? <Picked key={route.line} {...{ route, onOpen, onClear, onRoute }} />
      : <button ref={el} className="strip" onClick={() => onOpen(el.current)}><Words /><svg className="i" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>}</div>;
}

const RIP = 610, FLY = 750, LIFT = 80, ALL = RIP + FLY - LIFT, SLICES = 26; // milliseconds (it starts to fly LIFT before the last bit is off), and how many pieces the strip bends in
// How far along a movement is, for a start and a landing as soft as a and b say (the same curves as cubic-bezier(a,0,b,1))
const ease = (a, b) => p => { if (p <= 0) return 0; if (p >= 1) return 1; let lo = 0, hi = 1, t = p; for (let i = 0; i < 24; i++) { 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3 < p ? lo = t : hi = t; t = (lo + hi) / 2; } return 3 * t * t * (1 - t) + t ** 3; };
const tear = ease(0.42, 0.7), fly = ease(0.5, 0.2), soft = ease(0.4, 0.5);

/* Safari on iPhone colors the area behind its own buttons after whatever is fixed to the screen near them: a yellow strip on
   its way past turned all of it yellow. So nothing that moves here is fixed. The sheet is part of the page while it moves, and reaches behind the buttons */
const loosen = el => { el.style.setProperty("--y", `${scrollY}px`); el.style.setProperty("--h", `${el.clientHeight}px`); el.classList.add("loose"); };
const settle = el => el?.classList.remove("loose");

/* Rips the strip from left to right, then flies it up to where `home` is, while the sheet comes up underneath.
   Every movement is worked out ahead, one step per screen refresh, and starts and stops gently, so it stays smooth */
function tearOff(strip, home, sheet) {
  const a = strip.getBoundingClientRect(), b = home.getBoundingClientRect(), box = document.createElement("div"), time = { duration:ALL, fill:"both" }, steps = 88, bend = 56 * Math.min(1, a.width / 400) / a.width ** 2, lap = 1.5; // the pieces overlap by lap on both sides, so no gaps show
  const frames = make => Array.from({ length:steps + 1 }, (_, n) => { const t = n / steps * ALL; return make(t / RIP, Math.max(0, (t - RIP + LIFT) / FLY)); });
  box.className = "ripping"; box.setAttribute("aria-hidden", "true"); box.inert = true; box.style.top = `${scrollY}px`;
  const moves = [];
  for (let i = 0; i < SLICES; i++) {
    const w = a.width / SLICES, x = (i + 0.5) * w, piece = document.createElement("div"), copy = strip.cloneNode(true);
    Object.assign(piece.style, { left:`${a.left + i * w - lap}px`, top:`${a.top}px`, width:`${w + 2 * lap}px`, height:`${a.height}px` });
    Object.assign(copy.style, { width:`${a.width}px`, height:`${a.height}px`, marginLeft:`${lap - i * w}px`, clipPath:TOP });
    piece.append(copy); box.append(piece);
    moves.push([piece, frames((p, q) => {
      const loose = Math.max(0, a.width * 1.15 * tear(p) - x), flat = 1 - soft(q / 0.62), up = fly(q);
      const y = bend * loose * loose * flat + 12 * Math.sin(Math.PI * Math.min(1, q / 0.45)) ** 2 + (b.top - a.top) * up;
      return { transform:`translate(${((b.left - a.left) * up).toFixed(2)}px,${y.toFixed(2)}px) rotate(${(-Math.atan(2 * bend * loose) * flat).toFixed(4)}rad)` };
    })]);
  }
  document.body.append(box);
  const all = moves.map(([el, frames]) => el.animate(frames, time));
  const rise = a.top - b.top, under = Math.max(0, innerHeight + 130 - rise); // the sheet starts out of sight, catches up with the strip, then hangs from it
  all.push(sheet.animate(frames((_, q) => ({ transform:`translateY(${(rise * (1 - fly(q)) + under * (1 - soft(q / 0.6))).toFixed(2)}px)` })), time));
  strip.closest(".tear").previousElementSibling?.animate([{ transform:"none" }, { transform:"rotate(-.5deg)" }, { transform:"rotate(.45deg)" }, { transform:"rotate(-.2deg)" }, { transform:"none" }], { duration:RIP + 160, easing:"ease-in-out" });
  return { over:Promise.all(all.map(m => m.finished)).catch(() => {}), stop() { all.forEach(m => m.cancel()); box.remove(); } };
}

/* The sheet with the map. from: the strip to tear off, or null to just come up. children(moving): what's on it. The map itself waits until it's in place, because starting one can hold up the screen */
export function MapSheet({ from, onClose, children }) {
  const sheet = useRef(null), head = useRef(null), leaving = useRef(false), [flying, setFlying] = useState(!!from), [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const move = wantsIntro(); let on = true, rip = null;
    document.documentElement.classList.add("locked");
    if (move) loosen(sheet.current);
    if (move && from) { rip = tearOff(from, head.current, sheet.current); setTimeout(() => rip.over.then(() => { if (on) setFlying(false); }), 0); }
    else { setFlying(false); if (move) sheet.current.animate([{ transform:"translateY(100%)" }, { transform:"none" }], { duration:380, easing:"cubic-bezier(.2,.8,.2,1)" }).finished.then(() => settle(sheet.current), () => {}); }
    const t = setTimeout(() => setReady(true), 60), late = setTimeout(() => setFlying(false), ALL + 700); // whatever happens, the header shows
    MapSheet.stop = () => { if (rip) { rip.stop(); settle(sheet.current); } };
    return () => { on = false; clearTimeout(t); clearTimeout(late); rip?.stop(); document.documentElement.classList.remove("locked"); };
  }, []);
  useLayoutEffect(() => { if (!flying) MapSheet.stop?.(); }, [flying]); // the real header is in place now
  const close = () => {
    if (leaving.current) return; leaving.current = true;
    if (!wantsIntro()) return onClose();
    loosen(sheet.current); sheet.current.animate([{ transform:"none" }, { transform:"translateY(100%)" }], { duration:260, easing:"cubic-bezier(.5,0,.9,.6)", fill:"forwards" }); setTimeout(onClose, 260);
  };
  useEffect(() => { const key = e => e.key === "Escape" && close(); addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, []);
  return <div className="mapsheet page" ref={sheet} role="dialog" aria-modal="true" aria-label="Pick a route" onTouchStart={e => e.stopPropagation()}><Track />
    <div className="inside"><div className="strip head" ref={head} style={{ clipPath:TOP, visibility:flying ? "hidden" : undefined }}><Words /><button aria-label="Close" onClick={close}><Icon n="close" s={22} /></button></div>
      {ready && children(flying)}</div></div>;
}
