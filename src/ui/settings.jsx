import { useEffect, useState } from "react";
import { Icon } from "./icons.jsx";
import { Wheel } from "./wheel.jsx";

// The color of the track. "Sunset" is the main look, the rest are for a change.
export const TRACKS = { sunset:"Sunset", forest:"Green", ocean:"Blue", ember:"Red", blaze:"Orange", storm:"Purple" };

const range = (from, to, step = 1) => Array.from({ length:Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const two = n => String(n).padStart(2, "0");
const MILES = range(0, 26).map(n => [n, String(n)]);
const PARTS = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90].map(n => [n, String(n % 10 ? n : n / 10)]); // tenths for races like 3.1 and 13.1, plus the quarters
const MINUTES = range(5, 15).map(n => [n, String(n)]);
const SECONDS = range(0, 55, 5).map(n => [n, two(n)]);
const nearest = (options, n) => options.reduce((best, [v]) => Math.abs(v - n) < Math.abs(best - n) ? v : best, options[0][0]);

const splitMiles = d => { const miles = Math.min(26, Math.floor(d)); return { miles, part:nearest(PARTS, Math.round((d - miles) * 100)) }; };
const splitPace = s => ({ minute:Math.max(5, Math.min(15, Math.floor(s / 60))), second:nearest(SECONDS, s % 60) });

/* How far and how fast, on wheels. Each change starts from the newest numbers, so two wheels can spin at once */
function Run({ distance, pace, set }) {
  const { miles, part } = splitMiles(distance), { minute, second } = splitPace(pace);
  const far = change => set(d => { const n = { ...splitMiles(d.distance), ...change }; return { distance:(n.miles * 100 + n.part) / 100 }; });
  const fast = change => set(d => { const n = { ...splitPace(d.pace), ...change }; return { pace:n.minute * 60 + n.second }; });
  const rest = () => set(d => d.distance > 0 ? {} : { distance:0.1 }); // a run can't be 0 miles
  return (
    <div className="run">
      <div><h3>Distance</h3><div className="wheels">
        <Wheel label="Miles" options={MILES} value={miles} onChange={v => far({ miles:v })} onRest={rest} /><b>.</b>
        <Wheel label="Decimal part of a mile" options={PARTS} value={part} onChange={v => far({ part:v })} onRest={rest} />
        <span>Miles</span><i /><span>Decimal</span></div></div>
      <div><h3>Pace per mile</h3><div className="wheels">
        <Wheel label="Minutes a mile" options={MINUTES} value={minute} onChange={v => fast({ minute:v })} /><b>:</b>
        <Wheel label="Seconds" options={SECONDS} value={second} onChange={v => fast({ second:v })} />
        <span>Minutes</span><i /><span>Seconds</span></div></div>
    </div>
  );
}

const Choice = ({ name, value, options, onChange }) => (
  <div className="set"><span>{name}</span><div className="pick">{options.map(([id, label]) => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}</div></div>
);

export function Settings({ settings, place, onSave, onClose, onMove }) {
  const [draft, setDraft] = useState(settings);
  const set = change => setDraft(d => ({ ...d, ...(typeof change === "function" ? change(d) : change) }));
  const minutes = Math.round(draft.distance * draft.pace / 60), hours = Math.floor(minutes / 60);
  const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const time = !hours ? count(minutes, "minute") : minutes % 60 ? `${count(hours, "hour")} ${count(minutes % 60, "minute")}` : count(hours, "hour");
  const track = draft.track || "sunset";
  useEffect(() => {
    const key = e => e.key === "Escape" && onClose();
    document.documentElement.classList.add("locked"); addEventListener("keydown", key);
    return () => { document.documentElement.classList.remove("locked"); removeEventListener("keydown", key); };
  }, []);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Settings" onTouchStart={e => e.stopPropagation()} onTouchMove={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}>
      <div className="shade" onClick={onClose} />
      <div className="panel">
        <div className="top"><h2>Settings</h2><button className="x" aria-label="Close" onClick={onClose}><Icon n="close" s={22} /></button></div>
        <div className="set"><span className="where">{place}</span><button type="button" className="small" onClick={onMove}>Change location</button></div>
        <Run distance={draft.distance} pace={draft.pace} set={set} />
        <p className="total">Your run takes about <b>{time}</b></p>
        <div className="set"><span>Daylight runs only</span><button type="button" role="switch" aria-checked={draft.daylightOnly} aria-label="Daylight runs only" className="switch" onClick={() => set({ daylightOnly:!draft.daylightOnly })}><i /></button></div>
        <Choice name="Theme" value={draft.theme || "auto"} options={[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]} onChange={theme => set({ theme })} />
        <Choice name="Temperature" value={draft.tempUnit || "F"} options={[["F", "°F"], ["C", "°C"]]} onChange={tempUnit => set({ tempUnit })} />
        <div className="set tracks"><span>Track<small>{TRACKS[track]}</small></span><div>{Object.entries(TRACKS).map(([id, name]) => <button type="button" key={id} aria-label={name} aria-pressed={track === id} className={"dot " + id} onClick={() => set({ track:id })} />)}</div></div>
        <button className="main" onClick={() => { onSave({ ...draft, distance:Math.max(0.1, draft.distance) }); onClose(); }}>Save</button>
      </div>
    </div>
  );
}
