import { useState } from "react";
import { Bib, BigNumber } from "./bib.jsx";
import { Logo } from "./art.jsx";
import { Icon } from "./icons.jsx";
import { skyAt } from "../sky.js";

const SUNSET = skyAt(18.6, { sunrise:6.5, sunset:19.5 });
const INSIDE = [
  ["Best time", "Checks every start time from 5 AM to 9 PM, so you know exactly when to lace up."],
  ["Six things scored", "Rain, wind, feels-like temperature, dew point, air quality and sun, weighted by how much they matter on a run."],
  ["What to wear", "Clothes picked for how it will really feel."],
  ["Which way to go", "Start into the wind, and it pushes you home."],
];

/* The first visit: ask where you are */
export function Welcome({ onGrant, onSkip }) {
  const [asking, setAsking] = useState(false), [denied, setDenied] = useState(false);
  const canAsk = !!navigator.geolocation;
  const ask = () => {
    setAsking(true); setDenied(false);
    navigator.geolocation.getCurrentPosition(
      p => onGrant(p.coords.latitude, p.coords.longitude),
      err => { setAsking(false); if (err.code === 1) setDenied(true); else onSkip(); },
      { timeout:12000, enableHighAccuracy:false },
    );
  };
  return (
    <main className="welcome">
      <header><Logo /></header>
      <Bib title="Know when to run" sub="The best 2 hours, every day" sky={SUNSET} scene="hudson">
        <BigNumber label="Ready">READY?</BigNumber>
        <div className="ask">
          {denied && <p className="note"><b>Location is turned off.</b> Allow it for temprunture.com in your browser's settings, or use New York City.</p>}
          {canAsk && <button className="main" onClick={ask} disabled={asking}><Icon n="pin" s={22} />{asking ? "Finding you" : "Get my run forecast"}</button>}
          <button className="link" onClick={onSkip}>Use New York City instead</button>
          <small>Your location is only used to get your local forecast.</small>
        </div>
      </Bib>
      <section className="card inside"><h2>What's inside</h2>{INSIDE.map(([a, b]) => <p key={a}><b>{a}</b>{b}</p>)}</section>
    </main>
  );
}
