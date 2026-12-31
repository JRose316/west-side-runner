import { useEffect, useRef, useState } from "react";
import { Bib, BigNumber } from "./bib.jsx";
import { Logo } from "./art.jsx";
import { Icon } from "./icons.jsx";
import { Sheet } from "./sheet.jsx";
import { skyAt } from "../sky.js";
import { findPlaces, locationHelp } from "../places.js";

const SUNSET = skyAt(18.6, { sunrise:6.5, sunset:19.5 });
const INSIDE = [
  ["Best time", "Checks every start time from 5 AM to 9 PM, so you know exactly when to lace up."],
  ["Six things scored", "Rain, wind, feels-like temperature, dew point, air quality and sun, weighted by how much they matter on a run."],
  ["What to wear", "Clothes picked for how it will really feel."],
  ["Which way to go", "Start into the wind, and it pushes you home."],
];

/* Type a city or ZIP code. One match is used right away, more than one is a list to pick from */
function PlaceSearch({ onPick }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [found, setFound] = useState([]), [problem, setProblem] = useState("");
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  // Put the keyboard away and bring the list into view, or it can sit below the edge of a small phone
  const list = useRef(null);
  useEffect(() => { if (found.length) { document.activeElement?.blur(); list.current?.scrollIntoView({ block:"center" }); } }, [found]);
  const search = async e => {
    e.preventDefault();
    if (busy) return;
    setFound([]); setProblem("");
    if (text.trim().length < 2) { setProblem("Type a city or ZIP code first."); return; }
    setBusy(true);
    try {
      const places = await findPlaces(text);
      if (gone.current) return;
      if (places.length === 1) { onPick(places[0]); return; }
      if (places.length) setFound(places); else setProblem("No match. Check the spelling, or add the state or country.");
    } catch { if (!gone.current) setProblem("The search didn't answer. Check your connection and try again."); }
    if (!gone.current) setBusy(false);
  };
  return (
    <form className="find" onSubmit={search} role="search">
      <label htmlFor="place">Or type your city or ZIP code</label>
      <div><input id="place" value={text} onChange={e => { setText(e.target.value); setFound([]); setProblem(""); }} autoComplete="off" autoCorrect="off" enterKeyHint="search" maxLength={80} placeholder="Chicago or 60614" />
        <button disabled={busy}>{busy ? "Looking" : "Go"}</button></div>
      <div role="status">{problem && <p>{problem}</p>}</div>
      {found.length > 0 && <ul ref={list} aria-label="Pick your place">{found.map(p => <li key={p.lat + "," + p.lon}><button type="button" onClick={() => onPick(p)}><b>{p.name}</b>{p.where}</button></li>)}</ul>}
    </form>
  );
}

/* Ask the phone where it is, or type a place. children: anything between the search and the small print */
function PlacePicker({ button, onGrant, onPlace, children }) {
  const [asking, setAsking] = useState(false), [help, setHelp] = useState(null);
  const gone = useRef(false); // once a place is picked or this is closed, a slow answer from the phone doesn't count
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const canAsk = !!navigator.geolocation;
  const ask = () => {
    setAsking(true); setHelp(null);
    navigator.geolocation.getCurrentPosition(
      p => { if (!gone.current) onGrant(p.coords.latitude, p.coords.longitude); },
      err => { if (gone.current) return; setAsking(false); setHelp(locationHelp(err.code, navigator.userAgent, navigator.maxTouchPoints)); },
      { timeout:12000, enableHighAccuracy:false },
    );
  };
  return (
    <div className="ask">
      {help && <p className="note" role="alert"><b>{help.title}</b> {help.steps}</p>}
      {canAsk && <button className="main" onClick={ask} disabled={asking}><Icon n="pin" s={22} />{asking ? "Finding you" : button}</button>}
      <PlaceSearch onPick={onPlace} />
      {children}
      <small>Your location is only used to get your local forecast. Place names © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</small>
    </div>
  );
}

/* Tapping the place's name. Nothing changes until a new place is picked */
export const ChangePlace = ({ onGrant, onPlace, onClose }) => (
  <Sheet title="Change location" high onClose={onClose}>
    <PlacePicker button="Use my current location" onGrant={onGrant} onPlace={onPlace} />
  </Sheet>
);

/* The first visit: ask where you are */
export function Welcome({ onGrant, onPlace, onSkip }) {
  return (
    <main className="welcome">
      <header><Logo /></header>
      <Bib title="Know when to run" sub="The best 2 hours, every day" sky={SUNSET} scene="hudson">
        <BigNumber label="Ready">READY?</BigNumber>
        <PlacePicker button="Get my run forecast" onGrant={onGrant} onPlace={onPlace}>
          <button className="link" onClick={onSkip}>Use New York City instead</button>
        </PlacePicker>
      </Bib>
      <section className="card inside"><h2>What's inside</h2>{INSIDE.map(([a, b]) => <p key={a}><b>{a}</b>{b}</p>)}</section>
    </main>
  );
}
