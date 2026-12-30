import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons.jsx";

// The color of the track. "Sunset" is the main look, the rest are for a change.
export const TRACKS = { sunset:"Sunset", forest:"Green", ocean:"Blue", ember:"Red", blaze:"Orange", storm:"Purple" };

const pace = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/* Minus and plus. Hold one down to move faster */
function Stepper({ name, value, text, step, min, max, onChange }) {
  const now = useRef(value), timer = useRef(0); now.current = value;
  const move = dir => { const next = Math.min(max, Math.max(min, now.current + dir * step)); now.current = next; onChange(next); };
  const stop = () => clearTimeout(timer.current);
  const hold = dir => { stop(); const again = ms => { timer.current = setTimeout(() => { move(dir); again(90); }, ms); }; again(420); };
  useEffect(() => stop, []);
  const button = (dir, icon, label) => (
    <button type="button" aria-label={label} disabled={dir < 0 ? value <= min : value >= max} onClick={() => move(dir)}
      onPointerDown={() => hold(dir)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={e => e.preventDefault()}><Icon n={icon} s={22} /></button>
  );
  return <div className="set"><span>{name}</span><div className="step">{button(-1, "minus", `Less ${name.toLowerCase()}`)}<b aria-live="polite">{text}</b>{button(1, "plus", `More ${name.toLowerCase()}`)}</div></div>;
}

const Choice = ({ name, value, options, onChange }) => (
  <div className="set"><span>{name}</span><div className="pick">{options.map(([id, label]) => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}</div></div>
);

export function Settings({ settings, place, onSave, onClose, onMove }) {
  const [draft, setDraft] = useState(settings);
  const set = change => setDraft(d => ({ ...d, ...change }));
  const minutes = Math.round(draft.distance * draft.pace / 60), hours = Math.floor(minutes / 60);
  const time = hours ? `${hours} ${hours === 1 ? "hour" : "hours"} ${minutes % 60} minutes` : `${minutes} minutes`;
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
        <Stepper name="Distance" value={draft.distance} text={`${draft.distance} ${draft.distance === 1 ? "mile" : "miles"}`} step={0.25} min={0.25} max={26.75} onChange={distance => set({ distance })} />
        <Stepper name="Pace" value={draft.pace} text={`${pace(draft.pace)} a mile`} step={10} min={300} max={950} onChange={v => set({ pace:v })} />
        <p className="total">Your run takes about <b>{time}</b></p>
        <div className="set"><span>Daylight runs only</span><button type="button" role="switch" aria-checked={draft.daylightOnly} aria-label="Daylight runs only" className="switch" onClick={() => set({ daylightOnly:!draft.daylightOnly })}><i /></button></div>
        <Choice name="Theme" value={draft.theme || "auto"} options={[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]} onChange={theme => set({ theme })} />
        <Choice name="Temperature" value={draft.tempUnit || "F"} options={[["F", "°F"], ["C", "°C"]]} onChange={tempUnit => set({ tempUnit })} />
        <div className="set tracks"><span>Track<small>{TRACKS[track]}</small></span><div>{Object.entries(TRACKS).map(([id, name]) => <button type="button" key={id} aria-label={name} aria-pressed={track === id} className={"dot " + id} onClick={() => set({ track:id })} />)}</div></div>
        <button className="main" onClick={() => { onSave(draft); onClose(); }}>Save</button>
      </div>
    </div>
  );
}
