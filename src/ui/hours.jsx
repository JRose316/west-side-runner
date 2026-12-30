import { useState } from "react";
import { DEAL_BREAKERS } from "../scoring.js";
import { skyAt } from "../sky.js";
import { airWord, clockText, degrees, dewWord, scoreWord } from "../run.js";
import { Icon } from "./icons.jsx";

const PARTS = [["Morning", 0, 12], ["Afternoon", 12, 17], ["Evening", 17, 24]];
const tall = score => 14 + 138 * Math.pow(score / 100, 1.5); // the curve makes a good hour stand out from a fair one

/* One bar for each hour, side by side, painted with that hour's sky. The better the score, the taller it is. Tap for details */
export function Hours({ hours, best, sun, unit }) {
  const [open, setOpen] = useState(null);
  if (!hours.length) return null;
  const picked = hours.find(h => h.hr === open);
  const parts = PARTS.map(([name, from, to]) => [name, hours.filter(h => h.hr >= from && h.hr < to).length]).filter(([, n]) => n);
  return (
    <section className="hours">
      <h2>The sky, hour by hour</h2>
      <div className={"chart" + (hours.length > 14 ? " many" : "")} style={{ "--n":hours.length }}>
        {hours.map(h => {
          const inBest = best && Math.min(h.hr + 1, best.end) - Math.max(h.hr, best.start) >= 0.5; // at least half this hour is in the window
          const [from, to] = skyAt(h.hr + 0.5, sun).lane, isOpen = open === h.hr;
          return (
            <button key={h.hr} className={(inBest ? "best" : "") + (isOpen ? " open" : "")} aria-expanded={isOpen}
              aria-label={`${clockText(h.hr)}, ${h.score}, ${scoreWord(h.score)}`} onClick={() => setOpen(isOpen ? null : h.hr)}>
              <em className={h.score === 100 ? "full" : undefined}>{h.score}</em>
              <i style={{ height:tall(h.score), background:`linear-gradient(${from}, ${to})` }}>{h.dealBreakers.length > 0 && <Icon n="alert" s={16} />}</i>
              <b>{h.hr % 12 || 12}</b>
            </button>
          );
        })}
      </div>
      <div className="parts" style={{ "--n":hours.length }}>{parts.map(([name, n]) => <span key={name} style={{ gridColumn:`span ${n}` }}>{n / hours.length > 0.17 && name}</span>)}</div>
      {picked && <Details h={picked} best={best} unit={unit} />}
    </section>
  );
}

function Details({ h, best, unit }) {
  const mph = v => v == null ? "No data" : `${v} mph`;
  const rows = x => [
    ["Feels like", degrees(x.feels, unit)], [x.snow ? "Snow" : "Rain", `${x.p}%`], ["Wind", mph(x.w)],
    ["Gusts", mph(x.gust)], ["Dew point", dewWord(x.dew)], ["Air", airWord(x.aqi)],
  ];
  const mine = rows(h), top = best && rows(best);
  return (
    <div className="details">
      <p><b>{clockText(h.hr)}</b>{scoreWord(h.score)}{h.dealBreakers.length > 0 && <span className="bad">{h.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}</span>}</p>
      <dl>{mine.map(([name, value], i) => <div key={i}><dt>{name}</dt><dd>{value}</dd>{top && <dd className="vs">Best: {top[i][1]}</dd>}</div>)}</dl>
    </div>
  );
}
