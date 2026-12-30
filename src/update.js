// An app left open on a phone keeps running the version it started with, because phones bring it back without loading it again.
// So each time it comes back into view (or you pull to refresh), ask the site which version is current, and load that one if it's newer.

export const filesIn = html => [...new Set(html.match(/\/assets\/index-[\w-]+\.(?:js|css)/g) || [])].sort();
export const isNewer = (mine, theirs) => theirs.length > 0 && mine.length > 0 && mine.join() !== theirs.join();

const mine = typeof document === "undefined" ? [] : filesIn([...document.querySelectorAll("script[src], link[rel=stylesheet]")].map(el => el.src || el.href).join(" "));
let busy = false, last = 0;

/* Loads the new version if there is one. `keep` is handed to the new page, so you come back to the same tab */
export async function updateIfNew(keep, mayLoad = () => true) {
  if (busy || Date.now() - last < 10000) return;
  busy = true; last = Date.now();
  try {
    const theirs = filesIn(await (await fetch("/", { cache:"no-store" })).text());
    if (!isNewer(mine, theirs) || sessionStorage.getItem("wsr_version") === theirs.join()) return; // never load the same version twice in a row
    const ready = await Promise.all(theirs.map(f => fetch(f, { cache:"no-store" }).then(r => r.ok)));
    if (!ready.every(Boolean) || !mayLoad()) return;
    sessionStorage.setItem("wsr_version", theirs.join()); sessionStorage.setItem("wsr_keep", JSON.stringify(keep));
    location.reload();
  } catch {} // offline, or storage is off: carry on with this version
  finally { busy = false; }
}

/* What the last version handed over, once. Null on a normal opening */
export const kept = (() => { try { const k = JSON.parse(sessionStorage.getItem("wsr_keep")); sessionStorage.removeItem("wsr_keep"); return k; } catch { return null; } })();
