import { degrees, getOutfit } from "../run.js";

/* The clothes, drawn flat like a runner lays them out the night before. a: main color, b: trim */
const A = "var(--kit)", B = "var(--trim)", LINE = { stroke:"var(--kitline)", strokeWidth:2, strokeLinejoin:"round" };
const body = "M34 8 12 18 2 44l17 7 5-12v47h52V39l5 12 17-7-10-26L66 8c-3 9-29 9-32 0Z", longBody = "M34 8 16 16 3 74l15 5 9-34v41h46V45l9 34 15-5-13-58L66 8c-3 9-29 9-32 0Z";
const collar = <path d="M34 8c3 9 29 9 32 0" fill="none" stroke={B} strokeWidth="5" />;
const long = zip => <><path d={longBody} fill={A} {...LINE} />{collar}<path d="M4 69l15 5M96 69l-15 5" stroke={B} strokeWidth="5" />{zip && <path d={zip === "half" ? "M50 14v26" : "M50 14v72"} stroke={B} strokeWidth="4" />}</>;
const legs = (hem, extra) => <><path d={`M24 6h52l${hem > 70 ? "2" : "5"} ${hem}-19 2-10-${hem - 24}h-4l-10 ${hem - 24}-19-2Z`} fill={A} {...LINE} /><path d="M24 6h52l1 9H23Z" fill={B} />{extra}</>;
const DRAW = {
  tee:<><path d={body} fill={A} {...LINE} />{collar}<path d="M24 62h52" stroke={B} strokeWidth="6" /></>,
  singlet:<><path d="M32 6c0 16-2 22-9 28v52h54V34c-7-6-9-12-9-28h-8c-2 16-18 16-20 0Z" fill={A} {...LINE} /><path d="M23 60h54" stroke={B} strokeWidth="6" /></>,
  long:long(), half:long("half"), jacket:long("full"),
  shell:<><path d={longBody} fill={B} {...LINE} /><path d="M50 14v72" stroke={A} strokeWidth="4" /><path d="M36 8c-4-10 32-10 28 0-3 9-25 9-28 0Z" fill={A} {...LINE} /></>,
  shorts:<><path d="M18 14h64l12 62-36 5-8-32-8 32-36-5Z" fill={A} {...LINE} /><path d="M18 14h64l1.500 9h-67Z" fill={B} /></>,
  tights:legs(80), capris:legs(56),
  socks:<><g {...LINE}><path d="M46 22h24v26l18 14a11 11 0 0 1-9 19c-13-2-33-12-33-24Z" fill={A} /><path d="M14 14h24v26l18 14a11 11 0 0 1-9 19C34 71 14 61 14 49Z" fill={A} /></g><path d="M14 14h24v9H14ZM46 22h24v9H46Z" fill={B} /></>,
  gloves:<><path d="M30 84V52l-13-14a7 7 0 0 1 10-9l9 9V14a6 6 0 0 1 12 0v-3a6 6 0 0 1 12 0v4a6 6 0 0 1 12 0v6a6 6 0 0 1 11 2v35c0 8-5 12-5 26Z" fill={A} {...LINE} /><path d="M48 14v22M60 14v22M72 20v18" stroke="var(--kitline)" strokeWidth="2" /><path d="M29 73h49v12H29Z" fill={B} /></>,
  beanie:<><path d="M16 64c0-34 14-48 34-48s34 14 34 48Z" fill={A} {...LINE} /><circle cx="50" cy="13" r="8" fill={B} /><rect x="11" y="58" width="78" height="18" rx="6" fill={B} /></>,
  cap:<><path d="M12 58c0-26 14-38 34-38s32 14 32 38Z" fill={A} {...LINE} /><path d="M44 58h34c12 1 18 6 18 13-14-5-34-7-52-4Z" fill={B} /></>,
  sun:<><rect x="30" y="26" width="40" height="60" rx="8" fill={A} {...LINE} /><rect x="37" y="8" width="26" height="20" rx="4" fill={B} /><circle cx="50" cy="56" r="10" fill={B} /></>,
};
function pick({ slot, item }) {
  if (slot === "Shell") return "shell";
  if (slot === "Hands") return "gloves";
  if (slot === "Skin") return "sun";
  if (slot === "Socks") return "socks";
  if (slot === "Head") return item.startsWith("Cap") ? "cap" : "beanie";
  if (slot === "Bottom") return item.includes("shorts") ? "shorts" : item.startsWith("3/4") ? "capris" : "tights";
  return item.includes("jacket") ? "jacket" : item.startsWith("Half") ? "half" : item.startsWith("Long") ? "long" : item.startsWith("Singlet") ? "singlet" : "tee";
}
export const Clothes = ({ layer }) => <svg viewBox="0 0 100 92" aria-hidden="true">{DRAW[pick(layer)]}</svg>;

/* What to wear, for the best time */
export function Wear({ best, unit }) {
  const outfit = getOutfit(best);
  return (
    <section className="card wear"><h2>What to wear</h2>
      <ul className="kit">{outfit.layers.map(l => <li key={l.slot}><Clothes layer={l} /><p><b>{l.item.replace(" + ", " and ")}</b>{l.note[0].toUpperCase() + l.note.slice(1).replace(" + ", " and ")}</p></li>)}</ul>
      <p className="tip">Feels like {degrees(best.feels, unit)}. {outfit.feelPhrase.replace("&", "and")}. Dress for {unit === "C" ? "8 to 11°" : "15 to 20°"} warmer, because you'll heat up.</p>
    </section>
  );
}
