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

export function WindowNumber({ start, end }) {
  const a = clockParts(start), b = clockParts(end);
  return (
    <BigNumber label={`${a.time} ${a.half} to ${b.time} ${b.half}`}>
      {a.time}{a.half !== b.half && <small>{a.half}</small>}–{b.time}<small>{b.half}</small>
    </BigNumber>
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
