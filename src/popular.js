// Popular routes to pick on the route trial, from our own list of cities (cities.js)
// New York's lengths match the parks' own figures: the reservoir 1.58 miles, Central Park 6.1, Prospect Park 3.36.
import { CITIES } from "./cities.js";
import { lengthOf, miles } from "./route.js";
import { pathOf } from "./saved.js";

const NEAR = 25; // miles from the middle of the city
const CLOSE = 5; // miles from you to one of its routes. Further than that, places near you come first
// Miles from you to the nearest spot on a route. A straight stretch has few points, so look along it too
const awayFrom = (path, me) => Math.min(...path.map((b, i) => {
  if (!i) return miles(b, me);
  const a = path[i - 1], k = Math.cos(me[0] * Math.PI / 180), dx = (b[1] - a[1]) * k, dy = b[0] - a[0], long = dx * dx + dy * dy;
  const t = long ? Math.max(0, Math.min(1, ((me[1] - a[1]) * k * dx + (me[0] - a[0]) * dy) / long)) : 0;
  return miles([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], me);
}));
export function popularNear(place) {
  if (!place) return null;
  const me = [place.lat, place.lon], near = CITIES.filter(c => miles(c.at, me) <= NEAR).map(({ name, routes }) => {
    const list = routes.map(r => { const path = pathOf(r); return { ...r, popular:true, miles:lengthOf(path) * (r.back ? 2 : 1), away:awayFrom(path, me) }; });
    list.sort((a, b) => (a.away > CLOSE) - (b.away > CLOSE)); // the ones by you first, otherwise best known first
    return { city:name, routes:list, away:Math.min(...list.map(r => r.away)) };
  }).sort((a, b) => a.away - b.away)[0]; // between two cities, such as Dallas and Fort Worth, the one with a route nearest you
  return near ? { ...near, close:near.away <= CLOSE } : null;
}
