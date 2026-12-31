import { thin } from "../route.js";
import { pathOf } from "../saved.js";

/* A small drawing of a route's shape */
function Shape({ route }) {
  const path = thin(pathOf(route), 60), k = Math.cos(path[0][0] * Math.PI / 180), xs = path.map(p => p[1] * k), ys = path.map(p => -p[0]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y, size = 36 / Math.max(w, h, 1e-9);
  const at = i => `${(24 + (xs[i] - x - w / 2) * size).toFixed(1)} ${(24 + (ys[i] - y - h / 2) * size).toFixed(1)}`;
  return <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><path d={"M" + path.map((_, i) => at(i)).join("L")} /><circle cx={at(0).split(" ")[0]} cy={at(0).split(" ")[1]} r="3.500" /></svg>;
}

/* Routes to tap instead of drawing one. Each list is one row that slides sideways, so it stays the same height however long it gets */
export function PickRoute({ saved, places, title, note, long, onOpen, openId }) {
  const lists = [["Your routes", saved], [title, places]].filter(l => l[1].length || (l[0] === title && note));
  if (!lists.length) return null;
  return <section className="pickroute">{lists.map(([title, routes]) => <div key={title}><h2>{title}</h2>
    {!routes.length ? <p>{note}</p> : <ul>{routes.map(r => <li key={r.id}><button aria-pressed={r.id === openId} onClick={() => onOpen(r)}><Shape route={r} /><span><b>{r.name}</b><small>{long(r)}</small></span></button></li>)}</ul>}</div>)}</section>;
}
