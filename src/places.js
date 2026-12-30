// Finding a place without the phone's location: by the city or ZIP code someone types.
// Uses OpenStreetMap's free search, the same service that names your neighborhood. It allows a search when
// someone presses the button, but not one on every letter typed.
const SEARCH = "https://nominatim.openstreetmap.org/search";
const isZip = text => /^\d{5}(-\d{4})?$/.test(text);

export function searchUrl(typed) {
  const text = typed.trim().replace(/\s+/g, " ");
  const q = new URLSearchParams({ q:isZip(text) ? text.slice(0, 5) : text, format:"jsonv2", addressdetails:"1", limit:"5", layer:"address" });
  if (isZip(text)) q.set("countrycodes", "us"); // 60614 is also a postal code in Poland
  return `${SEARCH}?${q}`;
}

// The search's answers as places the app can use. "where" tells apart places that share a name
export function placesFrom(results) {
  const seen = new Set();
  return (Array.isArray(results) ? results : []).flatMap(r => {
    const lat = parseFloat(r.lat), lon = parseFloat(r.lon), a = r.address || {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const town = a.city || a.town || a.village || a.hamlet || a.municipality || a.county;
    const name = (r.addresstype === "postcode" ? a.neighbourhood || a.suburb || town : r.name) || town || r.name;
    if (!name) return [];
    const where = [town !== name && town, a.state !== name && a.state, a.country].filter(Boolean).join(", ");
    if (seen.has(name + where)) return [];
    seen.add(name + where);
    return [{ lat, lon, name, where, region:a["ISO3166-2-lvl4"] || "", country:(a.country_code || "").toUpperCase() }];
  });
}

export async function findPlaces(typed) {
  const r = await fetch(searchUrl(typed), { headers:{ "Accept-Language":"en" }, signal:AbortSignal.timeout?.(12000) });
  if (!r.ok) throw new Error(`Place search answered ${r.status}`);
  return placesFrom(await r.json());
}

// What to tell someone when the phone doesn't give a location. Codes: 1 refused, 2 couldn't tell, 3 took too long
export function locationHelp(code, agent = "", touch = 0) {
  if (code !== 1) return { title:"Your phone couldn't find you.", steps:"Try again, or type your city or ZIP code below." };
  const iPhone = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touch > 1); // iPads call themselves Macs
  if (/Instagram|FBAN|FBAV|Snapchat|TikTok|musical_ly|LinkedInApp/i.test(agent)) return { title:"This app is blocking your location.", steps:`Open temprunture.com in ${iPhone ? "Safari" : "Chrome"} instead, or type your city or ZIP code below.` };
  if (iPhone) {
    const browser = /CriOS/.test(agent) ? "Chrome" : /FxiOS/.test(agent) ? "Firefox" : /EdgiOS/.test(agent) ? "Edge" : "Safari Websites";
    return { title:"Your phone is blocking location.", steps:`Type your city or ZIP code below. Or open Settings, Privacy & Security, Location Services, ${browser}, and pick While Using the App.` };
  }
  if (/Android/.test(agent)) return { title:"Your phone is blocking location.", steps:"Type your city or ZIP code below. Or hold down your browser's icon, tap App info, Permissions, Location, and allow it." };
  return { title:"Your browser is blocking location.", steps:"Type your city or ZIP code below, or allow location for temprunture.com in your browser's settings." };
}
