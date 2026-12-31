// Routes kept on this phone, for the route trial. No account, and nothing is sent anywhere.
// A route is { id, name, line, back, miles, at }. line is the path as short text (see encode in paths.js)
import { decode, encode } from "./paths.js";
import { lengthOf } from "./route.js";

const KEY = "wsr_routes";
export const readRoutes = () => { try { const list = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(list) ? list.filter(r => r?.line && r.name) : []; } catch { return []; } };
export const writeRoutes = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
export const pathOf = route => decode(route.line);

// Puts a route at the top of the list. The same route drawn or opened again moves up instead of being listed twice.
// id: a route being changed right after it was drawn, which is replaced and keeps a name you gave it
export function keepRoute(list, { path, back = false, name, id }, at = Date.now()) {
  const line = encode(path), old = list.find(r => r.id === id) || list.find(r => r.line === line && !!r.back === back);
  const route = { id:old?.id || `${at}`, name:old?.named ? old.name : name || old?.name || "My route", named:!!old?.named, line, back, miles:lengthOf(path) * (back ? 2 : 1), at };
  return { route, list:[route, ...list.filter(r => r !== old)] };
}
export function renameRoute(list, id, name) {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 40);
  return clean ? list.map(r => r.id === id ? { ...r, name:clean, named:true } : r) : list;
}
