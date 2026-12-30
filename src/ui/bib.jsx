import { useLayoutEffect, useRef } from "react";
import { SkyArt, Pins } from "./art.jsx";
import { clockParts } from "../run.js";

const BIG = 180, WIDE = 325, TALL = 150; // biggest type size, width it may fill, height it should fill

/* The number on the bib. Any time fits: long ones like 11:45–1:45 get narrower type, stretched tall like real bib numbers */
export function BigNumber({ children, label }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    const fit = () => {
      el.style.fontSize = "100px"; el.style.transform = "none";
      const size = Math.min(BIG, (Math.min(WIDE, el.parentElement.clientWidth - 28) / el.offsetWidth) * 100);
      el.style.fontSize = size + "px";
      const stretch = Math.min(1.9, Math.max(1, TALL / (size * 0.86)));
      el.style.transform = `scaleY(${stretch})`;
    };
    fit();
    let on = true;
    document.fonts?.load("100px Anton", "0").then(() => { if (on) fit(); }).catch(() => {});
    addEventListener("resize", fit);
    return () => { on = false; removeEventListener("resize", fit); };
  }, [label]);
  return <div className="no" role="img" aria-label={label}><div ref={box}>{children}</div></div>;
}

const ROOM = 329, TALLEST = 104, DIGIT = 0.86; // width to fill, height of a row of digits, how tall Anton's digits are for their type size

/* The best time. Short ones like 5–7 PM or 11–1 PM go on one line. Longer ones like 2:30–4:30 PM get a line each,
   so the numbers stay big and keep their real shape. The dash and the AM or PM grow to fill what's left. */
export function WindowNumber({ start, end }) {
  const a = clockParts(start), b = clockParts(end), label = `${a.time} ${a.half} to ${b.time} ${b.half}`, both = a.half !== b.half;
  if (!a.time.includes(":")) return <BigNumber label={label}>{a.time}–{b.time}<small>{b.half}</small></BigNumber>;
  return <TwoLines a={a} b={b} both={both} label={label} />;
}

function TwoLines({ a, b, both, label }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current, [top, bottom] = el.children;
    const fit = () => {
      const room = Math.min(ROOM, el.parentElement.clientWidth - 32), wide = n => n.getBoundingClientRect().width;
      el.style.width = room + "px"; el.style.fontSize = "100px";
      const [, half] = bottom.children; half.style.fontSize = "100px";
      const numbers = Math.max(wide(top.children[0]), wide(bottom.children[0])), last = wide(bottom.children[0]), pm = wide(half);
      const size = Math.min(TALLEST / DIGIT, (room - 14) / (last + pm * 0.5) * 100, room * 0.8 / numbers * 100);
      el.style.fontSize = size + "px";
      half.style.fontSize = Math.min(size, (room - 14 - last * size / 100) / pm * 100) + "px";
    };
    fit();
    let on = true;
    document.fonts?.load("100px Anton", "0").then(() => { if (on) fit(); }).catch(() => {});
    addEventListener("resize", fit);
    return () => { on = false; removeEventListener("resize", fit); };
  }, [label]);
  return (
    <div className="no two" role="img" aria-label={label}><div ref={box}>
      <p><span>{a.time}</span>{both && <small>{a.half}</small>}<i /></p>
      <p><span>{b.time}</span><small>{b.half}</small></p>
    </div></div>
  );
}

export function Bib({ title, sub, sky, scene, wet, children }) {
  return (
    <section className="bib">
      <div className="art"><SkyArt sky={sky} scene={scene} wet={wet} /><h2>{title}</h2><p>{sub}</p></div>
      <Pins />
      {children}
    </section>
  );
}
