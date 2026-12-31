import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Track } from "./art.jsx";
import { Icon } from "./icons.jsx";
import { wantsIntro } from "./intro.jsx";

/* The tear-off strip along the bottom of the bib, and the sheet it opens. The map itself is a separate download (routekit.jsx) */
export const Way = ({ s = 27 }) => <svg className="i" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.500" cy="18.500" r="2.600" /><circle cx="18.500" cy="5.500" r="2.600" /><path d="M8.200 18.500H16a3.400 3.400 0 0 0 0-6.800H8.500a3.100 3.100 0 0 1 0-6.200h7.300" /></svg>;
const Words = () => <><Way /><span><b>Pick a route</b>Get the exact time to start it</span></>;
export const far = d => `${d.toFixed(d < 9.95 ? 1 : 0)} ${d.toFixed(1) === "1.0" ? "mile" : "miles"}`;

// The torn edge: little teeth along the top of the strip, and the same ones left behind on the bib
const TEETH = 40, tooth = i => `${(i / TEETH * 100).toFixed(2)}% ${i % 2 ? "0px" : "5px"}`, edge = Array.from({ length:TEETH + 1 }, (_, i) => tooth(i));
const TOP = `polygon(${edge.join(",")},100% 100%,0 100%)`, LEFT = `polygon(0 0,100% 0,${[...edge].reverse().join(",")})`;

/* route: the one picked, or null. gone: it's been torn off, so only the edge is left */
export function Strip({ route, gone, onOpen, onClear }) {
  const el = useRef(null);
  return <div className={"tear" + (gone ? " gone" : "")}>{gone && <i style={{ clipPath:LEFT }} />}
    {route ? <div className="strip on"><Way /><span><b>{route.name}</b>About {far(route.miles)}{route.back ? ", there and back" : ""}</span><button onClick={() => onOpen(null)}>Change</button><button onClick={onClear}>Clear</button></div>
      : <button ref={el} className="strip" onClick={() => onOpen(el.current)}><Words /><svg className="i" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>}</div>;
}

const RIP = 520, FLY = 580, SLICES = 26; // milliseconds, and how many pieces the strip bends in
const swing = q => q < 0.5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2;

/* Rips the strip from left to right, then flies it up to where `home` is, while the sheet comes up underneath.
   Every movement is worked out ahead, so it stays smooth while the map is loading */
function tearOff(strip, home, sheet) {
  const a = strip.getBoundingClientRect(), b = home.getBoundingClientRect(), box = document.createElement("div"), time = { duration:RIP + FLY, fill:"both" }, steps = 48, bend = 58 / a.width ** 2;
  box.className = "ripping"; box.setAttribute("aria-hidden", "true"); box.inert = true;
  const moves = [];
  for (let i = 0; i < SLICES; i++) {
    const w = a.width / SLICES, x = (i + 0.5) * w, piece = document.createElement("div"), copy = strip.cloneNode(true);
    Object.assign(piece.style, { left:`${a.left + i * w}px`, top:`${a.top}px`, width:`${w + 1.4}px`, height:`${a.height}px` });
    Object.assign(copy.style, { width:`${a.width}px`, height:`${a.height}px`, marginLeft:`${-i * w}px`, clipPath:TOP });
    piece.append(copy); box.append(piece);
    moves.push([piece, Array.from({ length:steps + 1 }, (_, n) => {
      const t = n / steps * (RIP + FLY), p = Math.min(1, t / RIP), q = Math.max(0, (t - RIP) / FLY), loose = Math.max(0, a.width * 1.15 * p ** 1.35 - x), flat = Math.max(0, 1 - q * 1.7) ** 1.5;
      const y = bend * loose * loose * flat + 16 * Math.sin(Math.PI * Math.min(1, q * 2)) * (q < 0.5 ? 1 : 0) + (b.top - a.top) * swing(q);
      return { transform:`translate(${((b.left - a.left) * swing(q)).toFixed(2)}px,${y.toFixed(2)}px) rotate(${(-Math.atan(2 * bend * loose) * flat).toFixed(4)}rad)` };
    })]);
  }
  document.body.append(box);
  const all = moves.map(([el, frames]) => el.animate(frames, time));
  const rise = a.top - b.top, under = Math.max(0, innerHeight - rise); // the sheet catches up with the strip, then hangs from it
  all.push(sheet.animate(Array.from({ length:steps + 1 }, (_, n) => { const q = Math.max(0, (n / steps * (RIP + FLY) - RIP) / FLY); return { transform:`translateY(${(rise * (1 - swing(q)) + under * Math.max(0, 1 - q * 1.9) ** 2).toFixed(2)}px)` }; }), time));
  strip.closest(".tear").previousElementSibling?.animate([{ transform:"none" }, { transform:"rotate(-.5deg)" }, { transform:"rotate(.45deg)" }, { transform:"rotate(-.2deg)" }, { transform:"none" }], { duration:RIP + 120 });
  return { over:Promise.all(all.map(m => m.finished)).catch(() => {}), stop() { all.forEach(m => m.cancel()); box.remove(); } };
}

/* The sheet with the map. from: the strip to tear off, or null to just come up. children(close) once there's time to draw it */
export function MapSheet({ from, onClose, children }) {
  const sheet = useRef(null), head = useRef(null), leaving = useRef(false), [flying, setFlying] = useState(!!from), [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const move = wantsIntro(); let on = true, rip = null;
    document.documentElement.classList.add("locked");
    if (move && from) { rip = tearOff(from, head.current, sheet.current); setTimeout(() => rip.over.then(() => { if (on) setFlying(false); }), 0); }
    else { setFlying(false); if (move) sheet.current.animate([{ transform:"translateY(100%)" }, { transform:"none" }], { duration:340, easing:"cubic-bezier(.2,.8,.2,1)" }); }
    const t = setTimeout(() => setReady(true), 60), late = setTimeout(() => setFlying(false), RIP + FLY + 700); // whatever happens, the header shows
    MapSheet.stop = () => { rip?.stop(); };
    return () => { on = false; clearTimeout(t); clearTimeout(late); rip?.stop(); document.documentElement.classList.remove("locked"); };
  }, []);
  useLayoutEffect(() => { if (!flying) MapSheet.stop?.(); }, [flying]); // the real header is in place now
  const close = () => {
    if (leaving.current) return; leaving.current = true;
    if (!wantsIntro()) return onClose();
    sheet.current.animate([{ transform:"none" }, { transform:"translateY(100%)" }], { duration:260, easing:"cubic-bezier(.5,0,.9,.6)", fill:"forwards" }); setTimeout(onClose, 260);
  };
  useEffect(() => { const key = e => e.key === "Escape" && close(); addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, []);
  return <div className="mapsheet page" ref={sheet} role="dialog" aria-modal="true" aria-label="Pick a route" onTouchStart={e => e.stopPropagation()}><Track />
    <div className="inside"><div className="strip head" ref={head} style={{ clipPath:TOP, visibility:flying ? "hidden" : undefined }}><Words /><button aria-label="Close" onClick={close}><Icon n="close" s={22} /></button></div>
      {ready && children}</div></div>;
}
