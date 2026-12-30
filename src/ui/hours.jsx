import { useState } from "react";
import { DEAL_BREAKERS, inWindow, topHours } from "../scoring.js";
import { skyAt } from "../sky.js";
import { airWord, clockText, compassWord, degrees, dewWord, scoreWord } from "../run.js";
import { Icon, Medal, WindArrow } from "./icons.jsx";

const PARTS = [["Morning", 0, 12], ["Afternoon", 12, 17], ["Evening", 17, 24]];
const tall = score => 14 + 138 * Math.pow(score / 100, 1.5); // the curve makes a good hour stand out from a fair one

/* One bar for each hour, side by side, painted with that hour's sky. The better the score, the taller it is. Tap for details */
export function Hours({ hours, best, sun, unit }) {
  const [open, setOpen] = useState(null);
  if (!hours.length) return null;
  const picked = hours.find(h => h.hr === open);
  const medals = topHours(hours, best);
  const parts = PARTS.map(([name, from, to]) => [name, hours.filter(h => h.hr >= from && h.hr < to).length]).filter(([, n]) => n);
  return (
    <section className="hours">
      <h2>The sky, hour by hour</h2>
      <div className={"chart" + (hours.length > 14 ? " many" : "")} style={{ "--n":hours.length }}>
        {hours.map(h => {
          const inBest = inWindow(h, best), place = medals.indexOf(h.hr) + 1;
          const [from, to] = skyAt(h.hr + 0.5, sun).lane, isOpen = open === h.hr;
          return (
            <button key={h.hr} className={(inBest ? "best" : "") + (isOpen ? " open" : "") + (place ? " won" : "")} aria-expanded={isOpen}
              aria-label={`${clockText(h.hr)}, ${h.score}, ${scoreWord(h.score)}${place ? `, ${["best", "second best", "third best"][place - 1]} hour` : ""}`} onClick={() => setOpen(isOpen ? null : h.hr)}>
              <em className={h.score === 100 ? "full" : undefined}>{h.score}</em>
              <i style={{ height:tall(h.score), background:`linear-gradient(${from}, ${to})` }}>{place > 0 && <Medal place={place} />}{h.dealBreakers.length > 0 && <Icon n="alert" s={16} />}</i>
              <b>{h.hr % 12 || 12}</b>
            </button>
          );
        })}
      </div>
      <div className="parts" style={{ "--n":hours.length }}>{parts.map(([name, n]) => <span key={name} style={{ gridColumn:`span ${n}` }}>{n / hours.length > 0.17 && name}</span>)}</div>
      {picked && <Details h={picked} unit={unit} />}
    </section>
  );
}

// How good a number is for running, from the same points the score is made of
const rate = s => s == null ? null : s >= 80 ? ["Great", ""] : s >= 65 ? ["Good", ""] : s >= 45 ? ["Fair", "fair"] : ["Poor", "bad"];

function Details({ h, unit }) {
  const mph = v => v == null ? "No data" : `${v} mph`;
  const blows = Number.isFinite(h.wd) && h.w > 0;
  // The three that count most say how good they are. Gusts are part of the wind's points
  const rows = [
    ["Feels like", degrees(h.feels, unit), rate(h.bd.temperature)], [h.snow ? "Snow" : "Rain", `${h.p}%`, rate(h.bd.precipitation)], ["Wind", mph(h.w), rate(h.bd.wind)],
    ["Gusts", mph(h.gust)], ["Dew point", dewWord(h.dew)], ["Air", airWord(h.aqi)],
  ];
  return (
    <div className="details">
      <p><b>{clockText(h.hr)}</b>{scoreWord(h.score)}{h.dealBreakers.length > 0 && <span className="bad">{h.dealBreakers.map(d => DEAL_BREAKERS[d].label).join(", ")}</span>}</p>
      <dl>{rows.map(([name, value, rating]) => <div key={name}><dt>{name}</dt><dd>{value}{name === "Wind" && blows && <WindArrow from={h.wd} />}</dd>{rating && <dd className={"rating " + rating[1]}>{rating[0]}</dd>}</div>)}</dl>
      {blows && <div className="from">Wind from the {compassWord(h.wd)}</div>}
    </div>
  );
}
