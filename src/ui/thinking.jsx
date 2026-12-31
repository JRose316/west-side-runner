import { useEffect, useLayoutEffect, useRef } from "react";
import { Landmark, hasDrawing } from "../landmarks.jsx";
import { Bridge, Track } from "./art.jsx";
import { wantsIntro } from "./intro.jsx";

/* A runner in stride, drawn from joints. Each joint swings on its own (see .runner in route.css) */
const Leg = ({ far }) => <g className={"leg" + (far ? " far" : "")}><g className="hip"><path d="M0 0V43" strokeWidth="17" /><path className="shorts" d="M0 2V21" strokeWidth="21" />
  <g transform="translate(0 43)"><g className="knee"><path d="M0 0 1 41" strokeWidth="12" /><g transform="translate(1 41)"><g className="ankle"><path className="shoe" d="M-6-6Q-9 5-7 7H19Q21 1 12-1L3-7Z" /></g></g></g></g></g></g>;
const Arm = ({ far }) => <g className={"arm" + (far ? " far" : "")} transform="translate(5 -50)"><g className="shoulder"><path d="M0 0V28" strokeWidth="11" /><g transform="translate(0 28)"><g className="elbow"><path d="M0 0V25" strokeWidth="9" /><circle cy="27" r="6" /></g></g></g></g>;
export const Runner = () => (
  <svg className="runner" viewBox="0 0 200 210" aria-hidden="true"><g transform="translate(96 108)"><g className="body">
    <Arm far /><Leg far /><Leg />
    <g transform="rotate(9)"><path d="M4-56 7-70" strokeWidth="12" /><path className="shirt" d="M-9-54Q2-62 13-53L12 2H-10Z" /><path className="bib" d="M1-41H13V-24H1Z" /><circle cx="10" cy="-79" r="14.500" /><path className="cap" d="M-4.500-81A14.500 14.500 0 0 1 23.500-85L36-81.500Q34-79 24-80Z" /></g>
    <Arm />
  </g></g></svg>
);

const AT_LEAST = 1500, AGAIN = 1000, AT_MOST = 9000, LEAVE = 420; // milliseconds
let seen = false; // the first time on this visit runs a little longer

/* While the best time is worked out: a runner on the track, your city sliding by, and the sun going round as the hours are tried.
   ready: the answer is in. It always leaves, and a tap skips it. With reduced motion turned on it doesn't show */
export function Thinking({ scene, name, ready, onDone }) {
  const box = useRef(null), began = useRef(0), leave = useRef(() => {}), done = useRef(onDone);
  done.current = onDone;
  useLayoutEffect(() => {
    if (!wantsIntro()) { done.current(); return; }
    began.current = performance.now();
    let gone = false, timer = 0;
    leave.current = () => {
      if (gone) return; gone = true; seen = true;
      // The runner sprints off, and the page opens up behind
      const time = { duration:LEAVE, easing:"cubic-bezier(.5,0,.8,.6)", fill:"forwards" };
      box.current.querySelector(".lane").animate([{ transform:"none" }, { transform:"translateX(110vw)" }], time);
      box.current.animate([{ clipPath:"polygon(-40% 0,140% 0,140% 100%,-60% 100%)" }, { clipPath:"polygon(140% 0,140% 0,140% 100%,120% 100%)" }], time);
      timer = setTimeout(() => done.current(), LEAVE);
    };
    const most = setTimeout(() => leave.current(), AT_MOST);
    return () => { clearTimeout(most); clearTimeout(timer); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => leave.current(), Math.max(0, (seen ? AGAIN : AT_LEAST) - (performance.now() - began.current)));
    return () => clearTimeout(t);
  }, [ready]);
  return (
    <div className="thinking page" ref={box} role="status" onPointerDown={() => leave.current()}><Track />
      <div className="say"><h2>Finding your best time</h2>{name && <p>{name}</p>}</div>
      <div className="view" aria-hidden="true">
        <div className="sunwheel"><i /></div>
        <svg className="town" viewBox="0 0 361 138">{[-2, -1, 0, 1, 2, 3, 4].map(i => <g key={i} transform={`translate(${i * 361} 0)`}><path className="hills" d="M0 138V112q46-16 96 0t92 2 92-12 81 10V138Z" />{hasDrawing(scene) ? <Landmark scene={scene} y={138} /> : <Bridge cx={180} y={131} s={0.62} ink="var(--ink)" />}</g>)}</svg>
        <div className="ground"><i /><i /><i /></div>
        <div className="lane"><Runner /></div>
      </div>
    </div>
  );
}
