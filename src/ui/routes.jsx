import { useState } from "react";
import { thin } from "../route.js";
import { pathOf } from "../saved.js";

/* A small drawing of a route's shape */
function Shape({ route }) {
  const path = thin(pathOf(route), 60), k = Math.cos(path[0][0] * Math.PI / 180), xs = path.map(p => p[1] * k), ys = path.map(p => -p[0]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, size = 36 / Math.max(w, h, 1e-9);
  const at = i => `${(24 + (xs[i] - x - w / 2) * size).toFixed(1)} ${(24 + (ys[i] - y - h / 2) * size).toFixed(1)}`;
  return <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><path d={"M" + path.map((_, i) => at(i)).join("L")} /><circle cx={at(0).split(" ")[0]} cy={at(0).split(" ")[1]} r="3.500" /></svg>;
}

const Row = ({ route, long, onOpen }) => <li><button onClick={() => onOpen(route)}><Shape route={route} /><span><b>{route.name}</b><small>{long(route)}{route.back ? ", there and back" : ""}</small></span></button></li>;

/* Routes to tap instead of drawing one */
export function PickRoute({ saved, popular, long, onOpen }) {
  const [all, setAll] = useState(false), shown = all ? saved : saved.slice(0, 4);
  if (!saved.length && !popular) return null;
  return <section className="card pickroute">
    {saved.length > 0 && <><h2>Your routes</h2><ul>{shown.map(r => <Row key={r.id} route={r} long={long} onOpen={onOpen} />)}</ul>
      {saved.length > shown.length && <button className="tool" onClick={() => setAll(true)}>Show all {saved.length}</button>}</>}
    {popular && <><h2>Popular in {popular.city}</h2><ul>{popular.routes.map(r => <Row key={r.id} route={r} long={long} onOpen={onOpen} />)}</ul></>}
  </section>;
}

/* The route on show, once it's saved: change its name, or remove it */
export function SavedRoute({ route, kept, onRename, onRemove, onKeep }) {
  const [name, setName] = useState(null);
  const done = e => { e.preventDefault(); onRename(name); setName(null); };
  if (!kept) return <section className="card savedroute"><h2>{route.name}</h2><p>Removed from your routes.</p><div><button className="tool" onClick={onKeep}>Save it again</button></div></section>;
  return <section className="card savedroute">
    {name === null ? <><h2>{route.name}</h2><p>Saved on this phone</p><div><button className="tool" onClick={() => setName(route.name)}>Rename</button><button className="tool" onClick={onRemove}>Remove</button></div></>
      : <form onSubmit={done}><label htmlFor="routename">Name this route</label><input id="routename" value={name} maxLength={40} autoFocus autoComplete="off" onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} />
        <div><button className="tool" type="button" onClick={() => setName(null)}>Cancel</button><button className="main" disabled={!name.trim()}>Save name</button></div></form>}
  </section>;
}
