import { useId, useMemo } from "react";
import { Landmark, hasDrawing, middle, onLand } from "../landmarks.jsx";

// The same "random" numbers every time, so the stars and ripples don't jump around
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const W = 361, H = 138, DECK = 112, S = 0.62; // the picture's size, the height of the bridge deck, the bridge's scale

/* The picture printed across the top of the bib: the sky at the hour you'd run, over a landmark near you (see landmarks.jsx) */
export function SkyArt({ sky, scene, wet }) {
  const bridge = scene === "hudson", drawn = hasDrawing(scene), land = onLand(scene);
  const id = useId().replace(/:/g, "");
  const own = middle(scene), cx = own ?? W / 2, shore = DECK + 7.5, ink = sky.dark ? "#0c0d2e" : "#3f3166", hill = sky.dark ? "#1b1b4a" : "#6d6396";
  const extras = useMemo(() => {
    const r = dice(11);
    return {
      stars:Array.from({ length:26 }, () => [r() * W, r() * 70, 0.5 + r() * 0.7, 0.35 + r() * 0.6]),
      lights:Array.from({ length:30 }, () => [r() * W, DECK + 2 + r() * 4.5, 0.6 + r() * 0.5, 0.4 + r() * 0.6]),
      ripples:Array.from({ length:12 }, () => { const q = r(), w = 5 + r() * 16 * (1 + q); return [cx + (r() - 0.5) * (22 + q * 44) - w / 2, shore + 2 + q * (H - shore - 5), w, 0.4 + r() * 0.5]; }),
      drops:Array.from({ length:40 }, () => [r() * W, r() * H, 0.3 + r() * 0.5]),
    };
  }, [cx]);
  // Low sun sits between the towers. Higher up it moves aside, so it never hides behind the words. In New York it stays between the towers.
  const high = sky.isDay && sky.height > 0.42, sunX = high && !own ? cx + 118 : cx, sunY = high ? 78 : DECK - 1 - Math.max(-0.1, sky.height) * 40;
  return (
    <svg className="sky" style={{ "--ink":ink, "--far":hill, "--glow":sky.dark ? "#ffd27a" : sky.sky[2] }} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={id + "s"} x2="0" y2="1">{sky.sky.map((c, i) => <stop key={i} offset={[0, 0.38, 0.78, 1][i]} stopColor={c} />)}</linearGradient>
        <linearGradient id={id + "w"} x2="0" y2="1">{sky.water.map((c, i) => <stop key={i} offset={i} stopColor={c} />)}</linearGradient>
        <radialGradient id={id + "g"}><stop offset="0" stopColor="#fff2c4" stopOpacity=".9" /><stop offset=".3" stopColor="#ffd789" stopOpacity=".5" /><stop offset="1" stopColor="#ffc070" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={W} height={shore} fill={`url(#${id}s)`} />
      {sky.dark && !wet && extras.stars.map(([x, y, r, o], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={o} />)}
      {sky.isDay && <g opacity={wet ? 0.35 : 1}><circle cx={sunX} cy={sunY} r={high ? (own ? 34 : 46) : 78} fill={`url(#${id}g)`} /><circle cx={sunX} cy={sunY} r={high ? 13 : 18} fill="#fff6d6" /></g>}
      {sky.dark && !wet && <path d={`M${(drawn && !own ? 308 : cx) + 6} 72a14 14 0 1 0 9 22 12 12 0 0 1-9-22Z`} fill="#fff6d6" />}
      {!drawn && <path d={bridge ? `M0 ${shore}V${DECK + 1}q70-5 144 1t126-3 91 1V${shore}Z` : `M0 ${shore}V96q46-16 96 0t92 2 92-12 81 6V${shore}Z`} fill={hill} />}
      {bridge && <Bridge cx={cx} y={DECK} s={S} ink={ink} />}
      {drawn && <Landmark scene={scene} y={shore} />}
      {sky.dark && !land && extras.lights.map(([x, y, r, o], i) => <circle key={i} cx={x} cy={y} r={r} fill="#ffdca0" opacity={o} />)}
      <rect y={shore - 0.3} width={W} height={H - shore + 0.3} fill={land ? ink : `url(#${id}w)`} />
      {land && <path d={`M0 ${H - 9}Q90 ${shore + 1} 190 ${H - 10}T361 ${shore + 5}`} fill="none" stroke={hill} strokeWidth="3" />}
      {(sky.isDay || sky.dark) && !high && !land && <g fill="#fff0c0">{extras.ripples.map(([x, y, w, o], i) => <rect key={i} x={x} y={y} width={w} height="1.7" rx=".9" opacity={o} />)}</g>}
      {wet && <><rect width={W} height={H} fill="#4a5578" opacity=".38" />{extras.drops.map(([x, y, o], i) => wet === "snow"
        ? <circle key={i} cx={x} cy={y} r="1.700" fill="#fff" opacity={o + 0.2} />
        : <path key={i} d={`M${x} ${y}l-3 10`} stroke="#fff" strokeWidth="1.200" strokeLinecap="round" opacity={o} />)}</>}
    </svg>
  );
}

/* The George Washington Bridge */
export function Bridge({ cx, y, s, ink }) {
  const lines = useMemo(() => {
    let d = "";
    for (let x = -98; x <= 98; x += 8) d += `M${x} ${-9 - (x / 107) ** 2 * 75}V0`;
    for (let x = 6; x < 123; x += 8) { const t = -84 * (1 - x / 123) ** 1.25; d += `M${-107 - x} ${t}V0M${107 + x} ${t}V0`; }
    return d;
  }, []);
  const tower = x => <g transform={`translate(${x} 3) scale(.92)`}>
    <path d="M-13 0V-96h7V0ZM6 0V-96h7V0ZM-13-96h26v9h-26ZM-13-52h26v5h-26Z" />
    <path d="M-6-87 6-52M6-87-6-52M-6-47 6-6M6-47-6-6" stroke={ink} strokeWidth="1.600" />
  </g>;
  return (
    <g transform={`translate(${cx} ${y}) scale(${s})`} fill={ink}>
      {tower(-107)}{tower(107)}
      <path d="M-300-3h600v5h-600Z" />
      <path d="M-107-84Q0 66 107-84Q142-14 230 0M-107-84Q-142-14-230 0" fill="none" stroke={ink} strokeWidth="2.400" />
      <path d={lines} stroke={ink} strokeWidth="1.150" />
    </g>
  );
}

function Pin({ x, y, r }) {
  const wire = (c, w, t) => <g fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" transform={t}><path d="M-19-4.500H15" /><path d="M-19 4.500H-9M7 4.500H15" /><circle cx="-21" r="4.800" /></g>;
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <circle cx="-9" cy="4.500" r="3" /><circle cx="7" cy="4.500" r="3" />
      {wire("#0007", 3, "translate(1 2.500)")}{wire("#9aa6ab", 3)}{wire("#f4f8f9", 1.1, "translate(0 -.6)")}
      <path d="M13-7h6a7 7 0 0 1 0 14h-6Z" fill="#b9c4c9" stroke="#7f8b90" /><path d="M15-4.500h4a4 4 0 0 1 3.500 2" stroke="#fff" strokeWidth="1.500" fill="none" />
    </g>
  );
}
export const Pins = () => <>
  <svg className="pinl" viewBox="0 0 64 60" aria-hidden="true"><Pin x={32} y={30} r={-38} /></svg>
  <svg className="pinr" viewBox="0 0 64 60" aria-hidden="true"><Pin x={32} y={30} r={218} /></svg>
</>;

/* The lane lines curving around the bend, behind everything */
export const Track = () => (
  <svg className="bend" viewBox="0 0 393 600" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
    {Array.from({ length:9 }, (_, i) => { const r = 150 + i * 52; return <path key={i} d={`M${470 - r} 600V520A${r} ${r} 0 0 1 470 ${520 - r}`} />; })}
  </svg>
);

export const Logo = ({ className = "" }) => (
  <span className={"logo " + className} role="img" aria-label="tempRUNture"><i>temp</i><em><span>RUN</span></em><i>ture</i></span>
);
