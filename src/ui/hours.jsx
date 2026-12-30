import { useState } from "react";
import { DEAL_BREAKERS } from "../scoring.js";
import { skyAt } from "../sky.js";
import { airWord, clockText, degrees, dewWord, scoreWord } from "../run.js";
import { Icon } from "./icons.jsx";

/* One lane for each hour, painted with that hour's sky. The better the score, the further it runs. Tap for details */
export function Hours({ hours, best, sun, unit }) {
  const [open, setOpen] = useState(null);
  if (!hours.length) return null;
  return (
    <section className="hours">
      <h2>The sky, hour by hour</h2>
      <ul className="track">
        {hours.map(h => {
          const inBest = best && Math.min(h.hr + 1, best.end) - Math.max(h.hr, best.start) >= 0.5; // at least half this hour is in the window
          const [from, to] = skyAt(h.hr + 0.5, sun).lane, isOpen = open === h.hr;
          return (
            <li key={h.hr} className={(inBest ? "best" : "") + (isOpen ? " open" : "")}>
              <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.hr)}>
                <span className="run" style={{ "--score":h.score, background:inBest ? undefined : `linear-gradient(90deg, ${from}, ${to})` }}><em>{h.score}</em></span>
                <b>{clockText(h.hr)}</b><span className="deg">{degrees(h.feels, unit)}</span>
                {h.dealBreakers.length > 0 && <Icon n="alert" s={20} className="warn" />}
              </button>
              {isOpen && <Details h={h} best={best} unit={unit} />}
            </li>
          );
        })}
      </ul>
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
      <p><b>{scoreWord(h.score)}</b>{h.dealBreakers.length > 0 && <span className="bad">{h.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}</span>}</p>
      <dl>{mine.map(([name, value], i) => <div key={i}><dt>{name}</dt><dd>{value}</dd>{top && <dd className="vs">Best: {top[i][1]}</dd>}</div>)}</dl>
    </div>
  );
}
