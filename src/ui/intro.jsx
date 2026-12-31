import { useLayoutEffect, useRef } from "react";
import { Logo, Track } from "./art.jsx";

export const wantsIntro = () => !!Element.prototype.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const ARRIVE = 620, WORDS = 760, GLIDE = 1350, END = 1900; // milliseconds

/* The opening. RUN races in, temp and ture catch up, then the whole name glides to its place in the header.
   The forecast is already loading underneath. A tap skips it, and if anything goes wrong it just goes away. */
export function Intro({ onDone }) {
  const box = useRef(null), skip = useRef(() => {});
  useLayoutEffect(() => {
    const el = box.current, timers = [], moves = [];
    let over = false, leaving = false;
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    const root = document.documentElement; // "intro" hides the name in the header, "hold" hides everything on the page
    const finish = () => { if (over) return; over = true; root.classList.remove("intro", "hold"); onDone(); };
    const fade = ms => { if (leaving) return; leaving = true; root.classList.remove("intro", "hold"); el.animate([{ opacity:1 }, { opacity:0 }], { duration:ms, fill:"forwards" }); later(finish, ms); };
    const go = (sel, frames, opts) => moves.push(el.querySelector(sel).animate(frames, { fill:"both", ...opts }));
    skip.current = () => fade(160);
    root.classList.add("intro", "hold");
    later(finish, 3600); // whatever happens, it's gone by now

    const play = () => {
      if (over || leaving) return;
      // Opened from the Home Screen, an iPhone can report a screen about 60 pixels too short, then correct it mid-animation.
      // A name that keeps centering itself would drop when that happens, so work out its place once and leave it there.
      const big = el.querySelector(".logo");
      big.style.marginTop = `${(innerHeight - big.offsetHeight) / 2}px`;
      el.classList.add("on");
      go(".bend", [{ opacity:0 }, { opacity:1 }], { duration:350 });
      go("em", [{ transform:"translateX(-130vw) skewX(-24deg)" }, { transform:"translateX(14px) skewX(-5deg)", offset:0.78 }, { transform:"skewX(-12deg)" }], { duration:ARRIVE, easing:"cubic-bezier(.15,.75,.3,1)" });
      go("i:first-child", [{ transform:"translateX(-24px)", opacity:0 }, { transform:"none", opacity:1 }], { delay:WORDS - 260, duration:260, easing:"ease-out" });
      go("i:last-child", [{ transform:"translateX(-34px)", opacity:0 }, { transform:"none", opacity:1 }], { delay:WORDS - 180, duration:260, easing:"ease-out" });
      later(() => {
        const home = document.querySelector("header .logo");
        if (leaving || !home) return fade(260);
        const a = big.getBoundingClientRect(), b = home.getBoundingClientRect();
        big.animate([{ transform:"none" }, { transform:`translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})` }], { duration:END - GLIDE, fill:"both", easing:"cubic-bezier(.5,0,.15,1)" });
        root.classList.remove("hold"); document.querySelector("main")?.animate([{ opacity:0 }, { opacity:1 }], { duration:END - GLIDE, easing:"ease-out" });
        el.querySelector(".back").animate([{ opacity:1 }, { opacity:0 }], { delay:120, duration:END - GLIDE - 120, fill:"both" });
        later(finish, END - GLIDE + 20);
      }, GLIDE);
    };
    Promise.race([document.fonts.load("italic 800 40px 'Barlow Condensed'", "RUN"), new Promise((_, no) => setTimeout(no, 900))]).then(play, () => fade(160));
    return () => { timers.forEach(clearTimeout); moves.forEach(m => m.cancel()); root.classList.remove("intro", "hold"); el.classList.remove("on"); };
  }, []);
  return <div className="introcard" ref={box} aria-hidden="true" onPointerDown={() => skip.current()}><div className="back page"><Track /></div><Logo className="big" /></div>;
}
