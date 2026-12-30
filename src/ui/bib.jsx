import { useLayoutEffect, useRef } from "react";
import { SkyArt, Pins } from "./art.jsx";
import { clockParts } from "../run.js";

/* Big type on the bib. It grows until it reaches the edges or its tallest size, and is never stretched or squeezed */
function Fit({ label, max, className = "", children }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    const fit = () => {
      el.style.fontSize = "100px";
      el.style.fontSize = Math.min(max, (el.parentElement.clientWidth - 32) / el.getBoundingClientRect().width * 100) + "px";
    };
    fit();
    let on = true;
    document.fonts?.load("100px Anton", "0").then(() => { if (on) fit(); }).catch(() => {});
    addEventListener("resize", fit);
    return () => { on = false; removeEventListener("resize", fit); };
  }, [label, max]);
  return <div className={"no " + className} role="img" aria-label={label}><div ref={box}>{children}</div></div>;
}

/* A word, like REST or READY? */
export const BigNumber = ({ label, children }) => <Fit label={label} max={170}>{children}</Fit>;

/* The best time, always on one line. AM or PM shows once, unless a time with minutes crosses noon */
export function WindowNumber({ start, end }) {
  const a = clockParts(start), b = clockParts(end), both = a.half !== b.half && a.time.includes(":");
  return <Fit label={`${a.time} ${a.half} to ${b.time} ${b.half}`} max={116} className="time">{a.time}{both && <small>{a.half}</small>}<i />{b.time}<small>{b.half}</small></Fit>;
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
