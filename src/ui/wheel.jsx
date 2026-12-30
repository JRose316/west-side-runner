import { useEffect, useLayoutEffect, useRef } from "react";

const ROW = 38; // the height of one row, same as in styles.css

/* A spinning wheel like the ones on iPhone. Flick it, tap a number next to the middle one, or use the arrow keys.
   options: [[value, text], …]. onChange runs as numbers pass the middle, onRest once it has stopped */
export function Wheel({ label, options, value, onChange, onRest }) {
  const box = useRef(null), moving = useRef(0), latest = useRef({});
  const found = options.findIndex(([v]) => v === value), at = found < 0 ? 0 : found;
  latest.current = { at, options, onChange, onRest };

  const paint = () => { // bend the rows away from the middle, like a drum
    const el = box.current, top = el.scrollTop / ROW;
    [...el.children].forEach((row, i) => {
      const far = Math.max(-2, Math.min(2, i - top));
      row.style.transform = `perspective(300px) rotateX(${far * -32}deg) scale(${1 - Math.abs(far) * 0.1})`;
      row.style.opacity = 1 - Math.min(1, Math.abs(far)) * 0.62;
    });
  };
  const spin = (i, smooth) => box.current.scrollTo({ top:i * ROW, behavior:smooth ? "smooth" : "instant" });
  const middle = () => Math.max(0, Math.min(latest.current.options.length - 1, Math.round(box.current.scrollTop / ROW)));

  useLayoutEffect(() => { spin(at); paint(); return () => clearTimeout(moving.current); }, []);
  useEffect(() => { if (!moving.current && middle() !== at) spin(at, true); }, [at]);

  const scrolled = () => {
    paint();
    const { at, options, onChange } = latest.current, i = middle();
    if (i !== at) onChange(options[i][0]);
    clearTimeout(moving.current);
    moving.current = setTimeout(() => { moving.current = 0; latest.current.onRest?.(); }, 140);
  };
  const keys = e => {
    const by = { ArrowDown:1, ArrowUp:-1, PageDown:5, PageUp:-5 }[e.key];
    if (!by) return;
    e.preventDefault(); spin(Math.max(0, Math.min(options.length - 1, middle() + by)), true);
  };
  return (
    <div className="slot"><div className="wheel" ref={box} role="listbox" aria-label={label} tabIndex={0} onScroll={scrolled} onKeyDown={keys}>
      {options.map(([v, text], i) => <div key={v} role="option" aria-selected={i === at} onClick={() => spin(i, true)}>{text}</div>)}
    </div></div>
  );
}
