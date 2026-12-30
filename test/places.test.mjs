import test from "node:test";
import assert from "node:assert/strict";
import { askOpenStreetMap, locationHelp, placesFrom, searchUrl } from "../src/places.js";

const params = typed => new URL(searchUrl(typed)).searchParams;
const chicago = { lat:"41.8755616", lon:"-87.6244212", addresstype:"city", name:"Chicago", address:{ city:"Chicago", state:"Illinois", country:"United States", country_code:"us", "ISO3166-2-lvl4":"US-IL" } };
const zip = { lat:"41.923", lon:"-87.652", addresstype:"postcode", name:"60614", address:{ postcode:"60614", suburb:"Lincoln Park", city:"Chicago", state:"Illinois", country:"United States", country_code:"us", "ISO3166-2-lvl4":"US-IL" } };

test("a ZIP code only searches the US", () => {
  assert.equal(params(" 60614 ").get("countrycodes"), "us");
  assert.equal(params("60614-1234").get("q"), "60614");
  assert.equal(params("Chicago").get("countrycodes"), null);
  assert.equal(params("SW1A 1AA").get("countrycodes"), null);
});
test("a city keeps its name, state and country for the landmark", () => {
  const [p] = placesFrom([chicago]);
  assert.deepEqual(p, { lat:41.8755616, lon:-87.6244212, name:"Chicago", where:"Illinois, United States", region:"US-IL", country:"US" });
});
test("a ZIP code is named after its neighborhood, not its number", () => {
  const [p] = placesFrom([zip]);
  assert.equal(p.name, "Lincoln Park"); assert.equal(p.where, "Chicago, Illinois, United States");
});
test("repeats and broken answers are left out", () => {
  assert.equal(placesFrom([chicago, chicago, { name:"Nowhere" }]).length, 1);
  assert.deepEqual(placesFrom(null), []); assert.deepEqual(placesFrom({ error:"busy" }), []);
});
test("the help matches the phone and what went wrong", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.2 Mobile/15E148 Safari/604.1";
  assert.match(locationHelp(1, safari).steps, /Safari Websites/);
  assert.match(locationHelp(1, safari.replace("Version/26.2", "CriOS/140.0")).steps, /Chrome/);
  assert.match(locationHelp(1, safari + " Instagram 400.0").steps, /in Safari instead/);
  assert.match(locationHelp(1, "Mozilla/5.0 (Macintosh)", 5).steps, /Safari Websites/);
  assert.match(locationHelp(1, "Mozilla/5.0 (Linux; Android 16)").steps, /App info/);
  assert.match(locationHelp(1, "Mozilla/5.0 (Windows NT 10.0)").title, /browser/);
  for (const code of [2, 3]) assert.doesNotMatch(locationHelp(code, safari).title, /block/);
});

const answers = (...list) => { let asked = 0; globalThis.fetch = async () => { const a = list[asked++]; if (a instanceof Error) throw a; return a; }; return () => asked; };
const yes = { ok:true, status:200, json:async () => ["found"] }, no = status => ({ ok:false, status }), cut = new TypeError("Failed to fetch");
test("a search that is turned away for a moment is asked again", async () => {
  let asked = answers(cut, yes);
  assert.deepEqual(await askOpenStreetMap("x", [0, 0]), ["found"]); assert.equal(asked(), 2);
  asked = answers(cut, no(503), yes);
  assert.deepEqual(await askOpenStreetMap("x", [0, 0]), ["found"]); assert.equal(asked(), 3);
});
test("it gives up after the last try, and right away on a clear no", async () => {
  let asked = answers(cut, cut, cut, yes);
  await assert.rejects(askOpenStreetMap("x", [0, 0])); assert.equal(asked(), 3);
  asked = answers(no(429), yes);
  await assert.rejects(askOpenStreetMap("x", [0, 0])); assert.equal(asked(), 1);
});
