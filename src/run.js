// Everything the page says about a run: times, words, direction, clothes, sharing.
// No page code in here. The score itself lives in scoring.js.

import { askOpenStreetMap } from "./places.js";
import { feelsLike } from "./forecast.js";
import { dayLabel, timeAt } from "./clock.js";
import { pickWindow } from "./scoring.js";
import { sunTimes } from "./sun.js";

// ─── Words and numbers ─────────────────────────────────────────────────────────
export const scoreWord = s => s >= 80 ? "Perfect" : s >= 65 ? "Good" : s >= 45 ? "Fair" : "Skip it";
const sl = s => scoreWord(s).toUpperCase();
export const airWord = v => v == null ? "No data" : v <= 50 ? "Good" : v <= 100 ? "Moderate" : v <= 150 ? "Sensitive" : "Unhealthy";
export const dewWord = d => d == null ? "No data" : d <= 55 ? "Dry" : d <= 60 ? "Mild" : d <= 65 ? "Humid" : d <= 70 ? "Muggy" : "Very muggy";
const toC = f => Math.round((f - 32) * 5 / 9);
export const degrees = (f, unit) => f == null ? "–" : `${unit === "C" ? toC(f) : f}°`;
const displayTemp = (f, unit) => unit === "C" ? `${toC(f)}°C` : `${f}°F`;
const fmt12 = h => h===0||h===24?"12am":h<12?`${h}am`:h===12?"12pm":`${h-12}pm`;

// 17.25 → { time:"5:15", half:"PM" }
export function clockParts(hour) {
  const total = Math.round(hour * 60), h = Math.floor(total / 60) % 24, m = total % 60;
  return { time:`${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}`, half:h < 12 ? "AM" : "PM" };
}
export const clockText = hour => { const { time, half } = clockParts(hour); return `${time} ${half}`; };
// "2:30 to 4:30 PM", or "11 AM to 1 PM" when it crosses noon
export const windowText = (start, end) => { const a = clockParts(start), b = clockParts(end); return `${a.time}${a.half === b.half ? "" : " " + a.half} to ${b.time} ${b.half}`; };

function fmt15(decHr){
  const h=Math.floor(decHr),m=Math.round((decHr-h)*60);
  if(m===0)return fmt12(h);
  const base=h===0||h===24?"12":h<=12?String(h):String(h-12);
  const suf=h<12||h===24?"am":"pm";
  return`${base}:${String(m).padStart(2,"0")}${suf}`;
}
// "2:15 – 4:15pm", or "11am – 1pm" when it crosses noon
function fmtRange(start,end){
  const a=fmt15(start),b=fmt15(end);
  return a.slice(-2)===b.slice(-2)?`${a.slice(0,-2)} – ${b}`:`${a} – ${b}`;
}

// ─── Now or later ──────────────────────────────────────────────────────────────
// For someone about to head out: how a run started now compares with the best time left today.
// windows come from pickWindow, earliest first. Null when there's nothing to compare, like before 5 AM or in the dark with daylight runs on.
export function getNow(windows, best, now) {
  const first = windows[0];
  if (now === null || !best || !first || first.start - now > 0.25) return null;
  const wait = best.score - first.score;
  if (first.start === best.start) return { score:first.score, isBest:true, headline:"Go now", detail:"The best time left today." };
  if (wait <= 0) return { score:first.score, headline:"Or go now", detail:"It's just as good." };
  const points = `Waiting adds ${wait} ${wait === 1 ? "point" : "points"}.`;
  return { score:first.score, headline:wait <= 3 ? "Or go now" : wait < 10 ? "Better if you wait" : "Worth the wait", detail:wait <= 3 ? `Almost as good. ${points}` : points };
}

// Is there no run left today? Then the page opens on Tomorrow. A rest day doesn't count: there's time left, just not good weather
export function isTodayOver({ today, tz }, daylightOnly, date = new Date()) {
  return !pickWindow(today.hours, { now:timeAt(date, tz), sunTimes:today.sunTimes, daylightOnly }).windows.length;
}

// ─── Direction ─────────────────────────────────────────────────────────────────
const COMPASS = ["north","northeast","east","southeast","south","southwest","west","northwest"];
export const compassWord = d => COMPASS[Math.round(d / 45) % 8];
export function getDirection(wd, ws) {
  if (ws < 6) return { calm:true, headline:"Go any way you like", detail:`The wind is calm at ${ws} mph, so start whichever way suits your route.` };
  if (!Number.isFinite(wd)) return { calm:true, headline:"Start into the wind", detail:`The forecast is missing the direction of the ${ws} mph wind. If you can feel it outside, face it first.` };
  const from = compassWord(wd);
  return { calm:false, headline:`Head ${from} first`, detail:`The wind is ${ws} mph from the ${from}. Face it while you're fresh, and it pushes you home.` };
}

// ─── Outfit ────────────────────────────────────────────────────────────────────
export function getOutfit(h){
  const feel=h.feels,rainy=h.p>40,misty=h.p>20&&h.p<=40,uvHigh=h.u>6,windy=h.w>15;
  const L=[];
  if(feel<=25)L.push({slot:"Top",item:"Heavy insulated jacket",note:"windproof shell essential"});
  else if(feel<=35)L.push({slot:"Top",item:"Thermal running jacket",note:"full zip, wind resistant"});
  else if(feel<=45)L.push({slot:"Top",item:"Half-zip + base layer",note:"moisture-wicking base underneath"});
  else if(feel<=55)L.push({slot:"Top",item:"Long sleeve running shirt",note:feel<50?"consider a light vest":"lightweight fabric"});
  else if(feel<=65)L.push({slot:"Top",item:"Short sleeve + arm warmers",note:"easy to strip mid-run"});
  else if(feel<=75)L.push({slot:"Top",item:"Short sleeve tech shirt",note:"breathable"});
  else L.push({slot:"Top",item:"Singlet or racerback",note:"max ventilation"});
  if(rainy)L.push({slot:"Shell",item:"Waterproof running jacket",note:"packable, taped seams if possible"});
  else if(misty||(windy&&feel<50))L.push({slot:"Shell",item:"Wind shell",note:"light enough to tie around waist"});
  if(feel<=30)L.push({slot:"Bottom",item:"Thermal tights",note:"full length, wind-blocking"});
  else if(feel<=45)L.push({slot:"Bottom",item:"Running tights",note:"full length"});
  else if(feel<=58)L.push({slot:"Bottom",item:"3/4 tights or capris",note:"or shorts + calf sleeves"});
  else L.push({slot:"Bottom",item:"Running shorts",note:"moisture-wicking liner"});
  if(feel<=35)L.push({slot:"Hands",item:"Running gloves",note:"thin wind-resistant pair"});
  else if(feel<=45)L.push({slot:"Hands",item:"Light gloves",note:"you'll likely pull these off mid-run"});
  if(feel<=30)L.push({slot:"Head",item:"Beanie + neck gaiter",note:"protect ears and neck"});
  else if(feel<=42)L.push({slot:"Head",item:"Running beanie",note:"keeps ears warm"});
  else if(rainy||uvHigh)L.push({slot:"Head",item:"Cap with brim",note:rainy?"keeps rain off your face":"shade from UV"});
  if(feel<=40)L.push({slot:"Socks",item:"Thermal running socks",note:"slightly thicker for cold"});
  else if(rainy)L.push({slot:"Socks",item:"Wool blend socks",note:"dries faster when wet"});
  else L.push({slot:"Socks",item:"No-show running socks",note:"standard"});
  if(uvHigh&&!rainy)L.push({slot:"Skin",item:"Sunscreen SPF 30+",note:"reapply if out over 90 min"});
  const fp=feel<=25?"Bitterly cold":feel<=35?"Very cold":feel<=45?"Cold":feel<=55?"Chilly":feel<=65?"Cool & comfortable":feel<=75?"Comfortable":feel<=82?"Warm":"Hot";
  return{layers:L,feel,feelPhrase:fp,rainy,uvHigh};
}

export function getWhyExplainer(bh,best,unit){
  const reasons=[];
  if(bh.p<=10)reasons.push("no precipitation in the forecast");
  else if(bh.p<=25)reasons.push(`only ${bh.p}% chance of rain`);
  if(bh.gust<=12)reasons.push("wind is barely noticeable");
  else if(bh.w<=12&&bh.gust<=20)reasons.push(`light ${bh.w} mph wind`);
  const feel=bh.feels,shown=displayTemp(feel,unit);
  if(feel>=55&&feel<=70)reasons.push(`it feels like ${shown}, perfect for running`);
  else if(feel>=48&&feel<55)reasons.push(`a crisp ${shown} feel`);
  else if(feel>70&&feel<=78)reasons.push(`${shown} is warm but manageable`);
  if(bh.aqi!=null&&bh.aqi<=50)reasons.push("air quality is excellent");
  if(bh.u<=3)reasons.push("the sun is gentle");
  if(reasons.length===0)reasons.push(best.score>=65?"conditions are decent across the board":"this is the best window available today");
  const top=reasons.slice(0,3);
  const cap=str=>str.charAt(0).toUpperCase()+str.slice(1);
  const good=top.length===1?`${cap(top[0])}.`:top.length===2?`${cap(top[0])} and ${top[1]}.`:`${cap(top[0])}, ${top[1]}, and ${top[2]}.`;
  // Say what's not great about it too
  const watch=[];
  if(bh.p>25)watch.push(`the chance of ${bh.snow?"snow":"rain"} reaches ${bh.p}%`);
  if(bh.gust>=25)watch.push(`gusts reach ${bh.gust} mph`);
  if(bh.feels<=40||bh.feels>=80)watch.push(`it feels like ${shown}`);
  return watch.length?`${good} Watch out: ${watch.join(" and ")}.`:good;
}

export const REST_DAYS = [
  { title:"Take a day off.", sub:"You've earned it." },
  { title:"Rest day confirmed.", sub:"Your legs will thank you tomorrow." },
  { title:"Nature says no.", sub:"Stretch, hydrate, try again tomorrow." },
  { title:"A great day to not run.", sub:"Seriously. Stay inside. Read something." },
  { title:"Rest day protocol activated.", sub:"Treat yourself. The miles will be there tomorrow." },
];

// ─── Seasonal fallback ─────────────────────────────────────────────────────────
const SEA = {
  0:{base:34,sw:6,rain:.35,wind:13,hum:62,uv:2,prev:315,aqi:35},
  1:{base:36,sw:7,rain:.32,wind:13,hum:60,uv:3,prev:300,aqi:35},
  2:{base:44,sw:8,rain:.38,wind:14,hum:58,uv:4,prev:270,aqi:40},
  3:{base:54,sw:9,rain:.38,wind:13,hum:55,uv:6,prev:250,aqi:45},
  4:{base:64,sw:9,rain:.35,wind:11,hum:57,uv:7,prev:230,aqi:50},
  5:{base:73,sw:8,rain:.30,wind:10,hum:60,uv:9,prev:225,aqi:60},
  6:{base:79,sw:7,rain:.35,wind:9,hum:63,uv:10,prev:220,aqi:65},
  7:{base:77,sw:7,rain:.35,wind:9,hum:64,uv:9,prev:225,aqi:60},
  8:{base:71,sw:8,rain:.30,wind:9,hum:63,uv:7,prev:240,aqi:45},
  9:{base:61,sw:9,rain:.32,wind:10,hum:61,uv:5,prev:270,aqi:40},
  10:{base:51,sw:8,rain:.35,wind:12,hum:62,uv:3,prev:295,aqi:38},
  11:{base:41,sw:7,rain:.35,wind:13,hum:63,uv:2,prev:315,aqi:35},
};
function seededRand(seed){let s=seed;return()=>{s=(s*1664525+1013904223)&0xffffffff;return(s>>>0)/0xffffffff;};}
// day is a date like "2026-12-30"
export function makeFallbackDay(day,{lat,lon,tz}){
  const [year,month,dayOfMonth]=day.split("-").map(Number);
  const m=SEA[month-1],rand=seededRand(year*10000+(month-1)*100+dayOfMonth);
  const isR=rand()<m.rain,ri=isR?0.4+rand()*0.6:0,wm=0.7+rand()*0.6,to=(rand()-0.5)*m.sw*2;
  const wd=Math.round((m.prev+(rand()-0.5)*90+360)%360),aqO=(rand()-0.5)*20;
  const hours=Array.from({length:19},(_,i)=>{
    const hr=i+5,tc=-Math.cos(((hr-6)/9)*Math.PI)*m.sw,temp=Math.round(m.base+to+tc);
    const rc=isR?30+ri*50*Math.sin(((hr-8)/13)*Math.PI):5+rand()*8;
    const wind=Math.round(Math.max(3,m.wind*wm*(0.7+0.3*Math.sin(((hr-8)/13)*Math.PI))));
    const hum=Math.round(Math.max(30,Math.min(95,m.hum+(isR?12:0)-(temp-m.base)*0.4)));
    const uc=hr>=7&&hr<=19?Math.sin(((hr-7)/12)*Math.PI):0;
    const uv=isR?0:parseFloat((m.uv*uc).toFixed(1));
    const aqi=Math.max(0,Math.round(m.aqi+aqO+(hr>=12&&hr<=17?10:0)));
    return{hr,t:temp,feels:Math.round(feelsLike(temp,wind)),dew:Math.round(temp-(100-hum)*0.36),p:Math.round(Math.max(0,Math.min(95,rc))),w:wind,gust:Math.round(wind*1.5),wd,h:hum,u:uv,aqi};
  });
  return{label:dayLabel(day),hours,sunTimes:sunTimes(day,lat,lon,tz)};
}

// ─── Location name ─────────────────────────────────────────────────────────────
// The neighborhood to show in the header, plus the state and country, which pick the landmark on the bib
export async function getLocationName(lat, lon) {
  const spot = `${Math.abs(lat).toFixed(2)}°${lat < 0 ? "S" : "N"}`;
  try {
    const a = (await askOpenStreetMap(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=15`, [1500])).address;
    return { name:a.neighbourhood || a.suburb || a.city_district || a.quarter || a.city || a.town || a.village || a.hamlet || a.county || spot, region:a["ISO3166-2-lvl4"] || "", country:(a.country_code || "").toUpperCase() };
  } catch { return { name:spot }; }
}

// ─── Feedback tracking ────────────────────────────────────────────────────────
// Replace AIRTABLE_TOKEN and AIRTABLE_BASE_ID with your actual values
// Get them from airtable.com → your base → Help → API docs
const AIRTABLE_TOKEN = "YOUR_AIRTABLE_TOKEN_HERE";
const AIRTABLE_BASE_ID = "YOUR_AIRTABLE_BASE_ID_HERE";
export async function submitFeedback(vote, bh, best, location, view) {
  if(!AIRTABLE_TOKEN || AIRTABLE_TOKEN.startsWith("YOUR_")) return; // skip if not configured
  try {
    const now = new Date();
    await fetch(`https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/Feedback`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${AIRTABLE_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: {
        Vote: vote === "up" ? "👍 Helpful" : "👎 Not helpful",
        Date: now.toISOString().slice(0,10),
        Time: now.toTimeString().slice(0,5),
        Day: view,
        Location: location || "Unknown",
        Score: best?.score || 0,
        Temp_F: bh?.t || 0,
        Precip_Pct: bh?.p || 0,
        Wind_MPH: bh?.w || 0,
        AQI: bh?.aqi || 0,
        Feels_Like_F: bh?.feels ?? 0,
        Gust_MPH: bh?.gust ?? 0,
        Dew_Point_F: bh?.dew ?? 0,
        UV: bh?.u || 0,
        Window_Start: best ? `${Math.floor(best.start)}:${String((best.start%1)*60).padStart(2,"0")}` : "",
      }})
    });
  } catch(e) { /* silent fail — feedback tracking is non-critical */ }
}

export async function doShare(bh,best,dateLabel,locationName,tempUnit){
  const win=fmtRange(best.start,best.end);
  const tempStr=`Feels like ${displayTemp(bh.feels,tempUnit)}`;
  const dow=dateLabel.split(",")[0];
  const text=`🏃 ${locationName} · ${dow}\n⏰ ${win} · ${best.score}/100 ${sl(best.score)}\n${tempStr} · ${bh.p}% chance of rain · ${bh.w}mph wind`;
  try{if(navigator.share){await navigator.share({title:"My Run Forecast",text,url:"https://temprunture.com"});return"shared";}await navigator.clipboard.writeText(text);return"copied";}
  catch(e){if(e.name!=="AbortError"){try{await navigator.clipboard.writeText(text);return"copied";}catch{}}return null;}
}

