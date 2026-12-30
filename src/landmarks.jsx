// The landmark across the top of the bib. It looks for one in your city first, then your state or country,
// then the closest one we have. If nothing fits, you get hills, sun and water.
//
// Every drawing is 361 wide and stands on the line y = 0, going up to about -64 so it stays below the words.
// It's drawn in one dark color (ink). "far" is the paler color for things in the distance.

const box = (x, w, h) => `M${x} 0v${-h}h${w}v${h}Z`;
const boxes = list => list.map(b => box(...b)).join("");
const one = d => `<path d="${d}"/>`;
const P = d => d.split(/(?=M)/).map(one).join(""); // each shape on its own, so overlapping shapes never cut holes in each other
const line = (d, w = 1.5, more = "") => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round" ${more}/>`;
const far = d => `<path d="${d}" class="far"/>`;
const snow = d => `<path d="${d}" class="snow"/>`;
const at = (x, y, s, art, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">${art}</g>`;
const many = (n, f) => Array.from({ length:n }, (_, i) => f(i)).join("");
// A low row of buildings, the same every time
const city = (from, to, tall, seed = 7) => { let d = "", x = from; while (x < to) { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647, w = 7 + r * 9; d += box(x, Math.min(w, to - x), tall * (0.35 + ((r * 7) % 1) * 0.65)); x += w + (r > 0.7 ? 1.5 : 0); } return one(d); };

// ─── Things that show up in more than one place ───
const HILLS = "M0 0V-10Q50-26 100-13T200-15T300-20T361-12V0Z";
const pine = (x, h) => P(`M${x} ${-h}l${h * 0.13} ${h * 0.3}h${-h * 0.05}l${h * 0.13} ${h * 0.26}h${-h * 0.06}l${h * 0.13} ${h * 0.3}H${x + 1}V0h-2V${-h * 0.14}H${x - h * 0.28}l${h * 0.13} ${-h * 0.3}h${-h * 0.06}l${h * 0.13} ${-h * 0.26}h${-h * 0.05}Z`);
const pines = list => list.map(([x, h]) => pine(x, h)).join("");
const palm = (x, h, lean = 0) => {
  const X = x + lean, leaf = (a, l) => { const r = a * Math.PI / 180, ex = X + Math.cos(r) * l, ey = -h + Math.sin(r) * l + l * 0.35, mx = X + Math.cos(r) * l * 0.6, my = -h + Math.sin(r) * l * 0.9 - l * 0.18; return `M${X} ${-h}Q${mx} ${my} ${ex} ${ey}Q${mx} ${my + l * 0.34} ${X} ${-h + 1.5}Z`; };
  const l = 9 + h * 0.12;
  return line(`M${x} 1Q${x + lean * 0.2} ${-h * 0.5} ${X} ${-h}`, 1.6 + h * 0.018) + P([-168, -128, -90, -50, -12, 18, 162].map(a => leaf(a, a === -90 ? l * 0.7 : l)).join(""));
};
const windmillPump = (x, h) => line(`M${x - 6} 0 ${x - 1} ${-h}h2L${x + 6} 0M${x - 4.5} ${-h * 0.25}h9M${x - 3} ${-h * 0.55}h6M${x - 5} ${-h * 0.02} ${x + 3} ${-h * 0.55}M${x + 5} ${-h * 0.02} ${x - 3} ${-h * 0.55}`, 1) + P(`M${x} ${-h - 1.5}h14l5-4v11l-5-4h-14Z`) + `<g transform="translate(${x} ${-h})">` + many(12, i => `<path transform="rotate(${i * 30})" d="M-.8-2-2.300-11h4.600L.8-2Z"/>`) + "</g>";
const suspension = (x1, x2, top, deck, tower) => {
  const mid = (x1 + x2) / 2, half = (x2 - x1) / 2; let d = "";
  const y = x => x < x1 ? -deck - (top - deck) * Math.pow(Math.max(0, x / x1), 1.5) : x > x2 ? -deck - (top - deck) * Math.pow(Math.max(0, (361 - x) / (361 - x2)), 1.5) : -deck - 2.5 - (top - deck - 2.5) * ((x - mid) / half) ** 2;
  let curve = ""; for (let x = 0; x <= 361; x += 3) curve += `${x ? "L" : "M"}${x} ${y(x).toFixed(1)}`;
  for (let x = 4; x < 361; x += 6) d += `M${x} ${y(x).toFixed(1)}V${-deck}`;
  return line(d, 0.65) + line(curve, 1.6) + P(`M0 ${-deck - 1.6}h361v3.600H0Z`) + tower(x1) + tower(x2);
};
const mountains = far("M0 0V-22L34-42 56-28 92-50 126-26 150-36 190-20 226-44 262-26 300-54 336-30 361-40V0Z") + snow("M92-50 82-44l6 1 4 5 5-6 7 1ZM300-54l-10 8 6-1 5 5 5-6 8 1ZM34-42l-7 4 5 1 4 3 5-4 4 0ZM226-44l-8 5 5 0 4 4 4-5 5 1Z");
const cactus = (x, h) => line(`M${x} 0V${-h}M${x} ${-h * 0.35}h${-h * 0.2}q-2 0-2-2V${-h * 0.72}M${x} ${-h * 0.25}h${h * 0.2}q2 0 2-2V${-h * 0.6}`, 1.8 + h * 0.06, 'stroke-linecap="round"');
const butte = (x, w, h) => P(`M${x - w * 0.8} 0 ${x - w * 0.42} ${-h * 0.42} ${x - w * 0.34} ${-h * 0.95} ${x - w * 0.2} ${-h}h${w * 0.45}l${w * 0.1} ${h * 0.07} ${w * 0.06} ${h * 0.52}L${x + w * 0.8} 0Z`);
const dome = (x, w, y) => `M${x - w / 2} ${-y}C${x - w * 0.62} ${-y - w * 0.55} ${x - w * 0.12} ${-y - w * 0.72} ${x} ${-y - w}C${x + w * 0.12} ${-y - w * 0.72} ${x + w * 0.62} ${-y - w * 0.55} ${x + w / 2} ${-y}Z`;
const round = (x, w, y) => `M${x - w / 2} ${-y}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${-y}Z`;
const capitol = x => P(boxes([[x - 52, 104, 13], [x - 22, 44, 17], [x - 11, 22, 27]]) + round(x, 20, 27) + `M${x - 3}-36h6v-6h-6ZM${x - 0.7}-40h1.400v-10h-1.400ZM${x - 24}-17h48l-24-6Z`) + line(many(17, i => `M${x - 48 + i * 6}-10v8`), 1, 'class="hole"');
const lighthouse = x => P(`M${x - 6} 0 ${x - 3.6}-44h7.200L${x + 6} 0ZM${x - 5.500}-44h11v-2.500h-11ZM${x - 2.8}-46h5.600v-7h-5.600ZM${x - 4}-53h8l-4-6Z` + box(x + 6, 24, 9) + `M${x + 4}-9h28l-5-7H${x + 9}Z`) + `<path class="hole" d="M${x - 5.300}-12l10.300-5v5l-10 5ZM${x - 4.600}-27l9-4.500v5l-8.700 4.500ZM${x - 1.700}-51h3.400v4h-3.400Z"/>`;
const ship = (x, s) => at(x, 0, s, P("M-15-5h30l-5 6h-20ZM-1-7V-32L-13-7ZM1-7V-30L13-7Z"));
const wheel = (x, r, y = r + 5) => line(`M${x - r} ${-y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0` + many(12, i => { const a = i * Math.PI / 6; return `M${x} ${-y}l${Math.cos(a) * r} ${Math.sin(a) * r}`; }), 1) + line(`M${x} ${-y} ${x - r * 0.5} 0M${x} ${-y} ${x + r * 0.5} 0`, 2.2) + P(many(16, i => { const a = i * Math.PI / 8, X = x + Math.cos(a) * r, Y = -y + Math.sin(a) * r; return `M${X - 1.7} ${Y - 1.7}h3.400v3.400h-3.400Z`; }));
const acacia = (x, h) => line(`M${x} 0Q${x + 1} ${-h * 0.5} ${x - 1} ${-h * 0.55}L${x - h * 0.4} ${-h * 0.88}M${x} ${-h * 0.5}L${x + h * 0.4} ${-h * 0.9}M${x} ${-h * 0.5}V${-h * 0.9}`, 1.8) + P(`M${x - h * 0.78} ${-h * 0.84}q${h * 0.1} ${-h * 0.16} ${h * 0.5} ${-h * 0.17}t${h * 0.7} ${h * 0.02}t${h * 0.36} ${h * 0.15}q${-h * 0.4} ${h * 0.07} ${-h * 0.78} ${h * 0.04}t${-h * 0.78} ${-h * 0.04}Z`);
const rocket = P("M174 0V-46q0-8 6.500-15 6.500 7 6.500 15V0ZM166 0V-28q0-5 3.700-10 3.700 5 3.700 10V0ZM188 0V-28q0-5 3.700-10 3.700 5 3.700 10V0Z") + P(boxes([[206, 9, 52], [140, 74, 3]]) + "M197-40h10v2.500h-10ZM190-22h17v2.500h-17ZM209-62h2v12h-2Z") + line("M206-6l9-8-9-8 9-8-9-8 9-8", 1, 'class="hole"');
const roof = (x, w, y, h) => `M${x - w / 2 - 5} ${-y - 2}Q${x - w * 0.3} ${-y - 2} ${x - w * 0.24} ${-y - h}H${x + w * 0.24}Q${x + w * 0.3} ${-y - 2} ${x + w / 2 + 5} ${-y - 2}L${x + w / 2} ${-y}H${x - w / 2}Z`;
const pagoda = (x, n, w) => P(many(n, i => { const W = w * (1 - i * 0.13), y = i * 10.5; return `M${x - W * 0.33} ${-y}v-7h${W * 0.66}v7Z` + roof(x, W, y + 6, 5); }) + `M${x - 0.9} ${-n * 10.5}h1.800v-11h-1.800Z`);
const arches = (x, w, y, h, n) => many(n, i => { const s = w / n, a = s * 0.6, X = x + s * i + s * 0.2; return `M${X} ${-y}v${-h + a / 2}a${a / 2} ${a / 2} 0 0 1 ${a} 0V${-y}Z`; });
const hole = d => `<path d="${d}" class="hole"/>`;

const giraffe = P("M0 0V-26q-1-6-6-8L-12-56l-5 2-1-2 5-4 2-3h2l1 5 4 20 12 6q3 2 3 8V0h-2.500V-18L-2-18V0Z");

// New York: the Empire State Building, the Statue of Liberty and a bridge like the George Washington
const empire = (x, s) => at(x, 0, s, P(boxes([[-19, 38, 9], [-15, 30, 22], [-10.5, 21, 62], [-8, 16, 69], [-5.500, 11, 74]]) + "M-3.500-74-2.600-84h5.200L3.500-74ZM-2-84-1-89H1L2-84ZM-.6-88h1.200v-14h-1.200Z") + line("M-6.500-59V-12M-2.200-66V-12M2.200-66V-12M6.500-59V-12", 1, 'class="hole" opacity=".55"'));
const liberty = (x, s) => at(x, 0, s, P(boxes([[-26, 52, 5], [-17, 34, 10]]) + "M-11-10-9.500-31h19L11-10ZM-11.500-31h23v-3.500h-23Z"
  + "M-9-34Q-8.500-48-8-55-8.500-63-6.500-69-8-76-9.500-83l3.200-1Q-4-77-2.500-71.500H3Q7-71 8-65 9.500-60 8-54 8.500-46 9.500-34ZM3.500-66 9.500-68 12-57 6-55ZM-1.700-70v-4h3.400v4ZM-11.700-85h6l-.8-2.500h-4.400ZM-8.700-83.500h1.800v-3h-1.800ZM-8.700-87.500q-3-3 .2-7.500 3.600 4 1.200 7.500Z")
  + `<ellipse cx="0" cy="-76" rx="2.900" ry="3.600"/>` + P("M-3.600-77.500h7.200v-1.800h-7.200Z" + [-66, -44, -22, 0, 22, 44, 66].map(a => { const r = a * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); return `M${n * 2.6 - c * 0.7} ${-78 - c * 1.2 - n * 0.7} ${n * 8} ${-78 - c * 7} ${n * 2.6 + c * 0.7} ${-78 - c * 1.2 + n * 0.7}Z`; }).join(""))
  + line("M-4.500-36Q-5-50-2-62M0-36Q-1-48 3-57M4.500-36Q4-45 6-52", 0.8, 'class="hole" opacity=".5"') + hole("M-6-27h2.500v10h-2.500ZM-1.200-27h2.400v10h-2.400ZM3.500-27h2.500v10h-2.500Z"));
const steel = (h, w) => x => P(`M${x - w} 3V${-h}h${w * 0.55}V3ZM${x + w * 0.45} 3V${-h}h${w * 0.55}V3ZM${x - w} ${-h}h${w * 2}v5h${-w * 2}ZM${x - w} ${-h * 0.55}h${w * 2}v2.600h${-w * 2}Z`) + line(`M${x - w * 0.45} ${-h + 5} ${x + w * 0.45} ${-h * 0.55}M${x + w * 0.45} ${-h + 5} ${x - w * 0.45} ${-h * 0.55}M${x - w * 0.45} ${-h * 0.5} ${x + w * 0.45}-10M${x + w * 0.45} ${-h * 0.5} ${x - w * 0.45}-10`, 1);

// ─── The scenes ───
const deco = x => P(`M${x - 6} 0V-60h4V0ZM${x + 2} 0V-60h4V0ZM${x - 5}-60h10v4h-10ZM${x - 5}-48h10v3.500h-10ZM${x - 5}-36h10v3.500h-10ZM${x - 5}-25h10v3h-10Z`);
const plain = x => P(`M${x - 5} 0V-56h3.500V0ZM${x + 1.500} 0V-56H${x + 5}V0ZM${x - 4}-56h8v3h-8ZM${x - 4}-40h8v2.500h-8Z`) + line(`M${x - 3}-38 ${x + 3}-18M${x + 3}-38 ${x - 3}-18`, 1);
const SCENES = {
  newyork:{ mid:180.5, art:suspension(131, 230, 54, 9, steel(54, 6)) + one(box(262, 99, 13)) + city(262, 361, 20, 5) + empire(290, 0.75) + P("M34 0q40-7 80 0Z") + liberty(76, 0.8) },
  water:null,  // hills, sun and water
  goldengate:{ red:true, art:far("M0 0V-18Q30-34 64-14T110 0ZM250 0Q290-30 330-26T361-34V0Z") + suspension(108, 252, 60, 13, deco) },
  lisbon:{ red:true, art:far(HILLS) + city(0, 80, 12) + suspension(112, 250, 56, 14, plain) },
  mackinac:{ art:suspension(112, 250, 56, 12, plain) + pines([[8, 17], [18, 23], [28, 15], [336, 17], [346, 24], [356, 18]]) },
  seattle:{ art:far("M190 0Q240-22 272-46q12-7 24 1 34 28 65 34V0Z") + snow("M272-46q12-7 24 1l12 11-8-2-6 5-8-7-7 6-5-5-10 5Z") + city(0, 150, 26) + city(206, 361, 17, 9) + P("M176.500 0 178.800-44h2.400L183.500 0ZM160-48q8-6 20-6t20 6q-8 4-20 4t-20-4ZM170-54q4-4 10-4t10 4ZM179.300-58h1.400v-9h-1.400Z") + line("M171 0 178.500-28 176-44M189 0 181.500-28 184-44M174-18h12", 1.6) },
  stlouis:{ art:city(0, 118, 25) + city(242, 361, 27, 5) + capitolSmall(180) + `<path d="M126 0C134-86 226-86 234 0H227C219-78 141-78 133 0Z"/>` },
  washington:{ art:far("M0 0V-9q40-9 90-3t100-2 100 0T361-9V0Z") + city(0, 66, 11, 5) + city(306, 361, 11, 9) + P("M110 0 112-54 115-61 118-54 120 0Z") + capitol(236) },
  chicago:{ art:city(0, 361, 27, 12) + P(boxes([[128, 24, 32], [131, 18, 46], [134, 10, 57], [212, 13, 46], [172, 11, 41], [192, 10, 36], [88, 12, 34], [272, 12, 31]]) + "M135.500-57h1.300v-9h-1.300ZM141.500-57h1.300v-9h-1.300ZM240 0 243-49h12L258 0ZM245-49h1.300v-11h-1.300ZM251.700-49h1.300v-11h-1.300ZM88-34h12v-6ZM212-46l6.500-5 6.500 5Z") + line("M243 0 254-24 244-47M255 0 244-24 254-47", 0.8, 'class="hole"') },
  losangeles:{ art:far("M0 0V-22Q60-44 130-26T250-30T361-24V0Z") + city(122, 236, 28, 3) + P(boxes([[168, 13, 42], [184, 10, 36]]) + round(174.5, 13, 42)) + palm(38, 52, 5) + palm(62, 38, -3) + palm(302, 46, -4) + palm(328, 57, 5) + palm(92, 28, 2) },
  palms:{ art:palm(30, 46, 8) + palm(56, 32, -4) + palm(300, 38, -8) + palm(330, 53, -5) + P("M0 0q50-9 100 0ZM258 0q50-9 103-1V0Z") + ship(196, 0.62) },
  miami:{ art:P(boxes([[92, 38, 20], [104, 14, 30], [109, 4, 37], [134, 34, 24], [146, 10, 34], [172, 36, 18], [184, 12, 31], [212, 40, 22], [226, 12, 36], [230.5, 3, 44]])) + hole(many(4, i => `M${96 + i * 40}-6h30v1.800h-30ZM${96 + i * 40}-11h30v1.800h-30Z`)) + palm(34, 50, 7) + palm(64, 34, -4) + palm(290, 38, 5) + palm(326, 53, -6) },
  hawaii:{ art:far("M120 0Q150-14 168-34l10-3 16 7 30 1 14-5 12 8Q290-8 361-6V0Z") + palm(28, 48, 9) + palm(54, 34, -3) + palm(334, 44, -9) + P("M0 0q40-8 84 0Z") },
  vegas:{ art:far("M0 0V-18L40-30 80-20 130-34 180-18 240-30 300-22 361-32V0Z") + city(120, 260, 24, 4) + wheel(258, 26) + P("M92 0 95-46h3L101 0ZM84-50h25l-4 5H88ZM88-50h17l-4-5h-9ZM96-55h1v-12h-1ZM148 0 163-28 178 0Z") + palm(52, 27, 2) + palm(310, 27, -2) + palm(322, 20, 1) },
  desert:{ land:true, art:far("M0 0V-15h40l8 5h70l9-5h60l8 6h90l8-8h68V0Z") + butte(92, 46, 40) + butte(252, 58, 46) + butte(320, 26, 34) + cactus(40, 34) + cactus(168, 25) + cactus(196, 15) },
  balloons:{ land:true, art:far("M0 0V-12h60l10 6h80l12-8h90l10 7h99V0Z") + balloon(84, -38, 1.05) + balloon(150, -22, 0.62) + balloon(268, -34, 1) + balloon(222, -30, 0.5) + balloon(326, -20, 0.6) + butte(30, 30, 20) },
  arch:{ land:true, art:far("M0 0V-14h70l8 5h80l10-6h120l8 6h65V0Z") + P("M132 0Q134-22 141-38 150-59 172-60 200-61 213-42 222-28 226 0H205Q206-20 199-33 190-46 172-45 159-43 156-28 153-12 154 0ZM96 0q30-12 60-5h70q30-4 56 5Z") },
  rockies:{ land:true, art:mountains + pines([[14, 26], [28, 34], [44, 22], [66, 28], [300, 24], [318, 34], [334, 27], [350, 38], [84, 18], [282, 18]]) },
  pines:{ art:far("M0 0V-20Q50-38 104-22T206-26T300-34T361-20V0Z") + pines([[12, 34], [28, 46], [44, 30], [60, 38], [76, 22], [280, 24], [298, 38], [314, 30], [332, 48], [350, 36]]) },
  blueridge:{ land:true, art:`<g opacity=".55">${far("M0 0V-34Q50-52 104-38T206-44T306-50T361-38V0Z")}</g>` + far("M0 0V-22Q60-38 120-24T240-30T361-22V0Z") + P("M0 0V-9Q70-22 140-9T270-12T361-14V0Z") + pines([[30, 34], [46, 26], [318, 28], [336, 37]]) },
  devilstower:{ land:true, art:far(HILLS) + P("M116 0Q140-14 148-22L157-54Q168-59 192-58 204-57 207-53L216-22Q226-12 250 0Z") + line(many(9, i => `M${162 + i * 4.900}-55 ${155 + i * 6.800}-24`), 0.9, 'class="hole"') + pines([[20, 26], [38, 34], [56, 22], [100, 18], [268, 18], [304, 24], [324, 34], [344, 27]]) },
  badlands:{ land:true, art:far("M0 0V-20l16-14 10 12 18-20 14 18 20-12 16 14 24-22 18 20 16-8 20 14 22-18 16 14 20-20 18 18 20-12 18 14 22-20 16 16L361-20V0Z") + P("M0 0V-8l14-10 12 9 20-18 16 19 18-6 22 12h60l20-10 18 8 22-20 18 18 20-8 24 6 26-17 18 15 33-6V0Z") },
  rainier:{ art:far("M60 0Q120-20 158-52q16-12 34-1 42 34 108 53Z") + snow("M158-52q16-12 34-1l20 17-10-1-7 8-10-9-9 9-8-10-10 9-6-7-12 3Z") + pines([[10, 28], [26, 40], [42, 30], [58, 22], [296, 22], [312, 32], [330, 42], [348, 31]]) },
  hood:{ art:far("M70 0 148-34 176-60l8 1 32 27L300 0Z") + snow("M176-60l8 1 22 19-10-1-6 8-8-9-9 9-6-7-12 2Z") + pines([[10, 30], [26, 42], [42, 28], [58, 34], [296, 26], [312, 36], [330, 44], [348, 30]]) },
  denali:{ land:true, art:far("M0 0V-16L40-26 84-24 128-46 150-50 176-64 206-48 236-44 280-22 320-28 361-14V0Z") + snow("M84-24 128-46 150-50 176-64 206-48 236-44 280-22 262-26 246-22 230-32 214-24 196-36 180-26 160-38 142-26 124-33 108-24Z") + pines([[12, 20], [24, 28], [38, 18], [322, 20], [336, 30], [350, 22]]) },
  halfdome:{ land:true, art:far("M0 0V-40L30-46 60-30 96-26 120-10 140 0ZM300 0 320-24 361-38V0Z") + P("M150 0 172-26Q178-50 202-58 218-60 220-52L224-22 250-12 280 0Z") + pines([[14, 30], [30, 40], [48, 26], [70, 32], [92, 20], [296, 24], [314, 36], [332, 28], [350, 38]]) },
  texas:{ land:true, art:far(HILLS) + windmillPump(112, 46) + barn(236) + cactus(320, 24) + cactus(48, 17) + P("M0 0v-2h361v2Z") },
  alamo:{ land:true, art:P("M124 0V-28h22V-31q8 0 10-6 2-10 10-14 7-6 14-6t14 6q8 4 10 14 2 6 10 6v3h22V0Z" + boxes([[78, 46, 15], [236, 60, 13]])) + hole("M173 0v-15a7 7 0 0 1 14 0V0ZM175-32h10v9h-10ZM139-19h7v9h-7ZM214-19h7v9h-7Z") + cactus(48, 27) + cactus(322, 32) },
  austin:{ land:true, art:far(HILLS) + city(0, 100, 24, 3) + city(268, 361, 28, 6) + at(180, 0, 1.18, capitol(0)) },
  dallas:{ land:true, art:city(0, 361, 27, 17) + P("M231 0 233-46h4L239 0Z" + boxes([[120, 14, 44], [138, 12, 36], [160, 16, 40], [184, 11, 34], [78, 13, 33]]) + "M160-40 168-50 176-40Z") + `<circle cx="235" cy="-52" r="10"/>` + line("M225 0 233-40M245 0 237-40M225-52h20M228-59h14M228-45h14", 1, 'class="hole"') },
  rocket:{ land:true, art:rocket + palm(44, 34, 3) + palm(66, 24, -2) + palm(318, 30, -3) + P("M0 0q50-6 110 0ZM250 0q50-6 111-2V0Z") },
  neworleans:{ art:city(0, 118, 17, 3) + city(243, 361, 18, 8) + P(boxes([[142, 76, 24], [145, 15, 34], [200, 15, 34], [170, 20, 38]]) + "M143-34h19L152.500-54ZM198-34h19L207.500-54ZM168-38h24L180-66ZM160-24h40l-20-11Z") + hole("M174 0v-11a6 6 0 0 1 12 0V0ZM149-6v-7a3.500 3.500 0 0 1 7 0v7ZM204-6v-7a3.500 3.500 0 0 1 7 0v7ZM180-31m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0") + palm(120, 22, 1) + palm(240, 22, -1) },
  steamboat:{ art:far(HILLS) + P("M98 2q-8-4-10-10h184l-5 10ZM108-9h146v-9H108ZM116-19h128v-8H116ZM150-28h40v-8h-40ZM106-18h150v-1.500H106ZM112-27h136v-1.500H112Z" + "M132-28h5v-32h-5ZM144-28h5v-32h-5ZM130-60h9v-3h-9ZM142-60h9v-3h-9Z") + hole(many(16, i => `M${112 + i * 9}-15.500h5v5h-5Z`) + many(13, i => `M${120 + i * 9.300}-25h5v5h-5Z`)) + line("M262-12m-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0M247-12h30M262-27v30M251.400-22.600l21.200 21.200M272.600-22.600l-21.200 21.200", 2.2) + pines([[20, 18], [34, 24], [330, 22], [346, 17]]) },
  nashville:{ art:city(0, 361, 25, 21) + P("M160 0V-42q2-3 2-20l3 0 4 14h22l4-14 3 0q0 17 2 20V0Z" + boxes([[108, 14, 36], [216, 15, 34], [244, 11, 30], [84, 13, 28]])) + hole("M176-46h8v36h-8Z") },
  philadelphia:{ art:city(0, 128, 24, 5) + city(232, 361, 27, 9) + P("M150-59h60v6h-60ZM174-53h12v5h-12ZM168-48q12-5 24 0 5 4 6 18 2 12 12 18v4h-60v-4q10-6 12-18 1-14 6-18ZM176-8h8q0 6-4 6t-4-6ZM144 0V-62h6V0ZM210 0V-62h6V0ZM138 0v-3h84v3Z") + line("M182-46l-2 8 4 6-3 7 4 5-2 7", 1.3, 'class="hole"') + line("M163-24h34", 1, 'class="hole"') },
  boston:{ art:city(0, 90, 24, 4) + city(276, 361, 21, 8) + [124, 238].map(x => P(`M${x - 9} 0 ${x - 1.8}-38V-62h3.600v24L${x + 9} 0h-4L${x}-30 ${x - 5} 0Z`) + line(many(9, i => `M${x} ${-60 + i * 2.6}L${x - 54 + i * 5} -11M${x} ${-60 + i * 2.6}L${x + 54 - i * 5} -11`), 0.8)).join("") + P("M0-11.500h361v3.500H0Z") },
  lighthouse:{ art:far("M0 0q60-16 130-8t110 8Z") + P("M206 0q12-10 34-9 14-4 34-3 40-4 87 3V0Z") + at(278, -10, 0.86, lighthouse(0)) + ship(96, 0.85) + ship(142, 0.5) },
  vermont:{ land:true, art:far("M0 0V-24Q50-46 104-28T206-36T300-44T361-26V0Z") + P("M166 0V-20h42V0ZM160-20h54l-7-10h-40ZM150 0V-28h16V0ZM148-28h20L158-62Z") + hole("M178-4v-8h4v8ZM190-4v-8h4v8ZM154-14h8v-8h-8Z") + pines([[14, 26], [30, 36], [48, 24], [110, 22], [126, 30], [232, 28], [248, 20], [318, 26], [336, 37], [352, 27]]) },
  atlanta:{ art:city(0, 361, 24, 31) + wheel(104, 24) + P(boxes([[176, 17, 44], [204, 12, 36], [226, 14, 32], [150, 12, 30], [262, 12, 33]]) + "M176-44h17l-8.500-14ZM184-56h1.200v-10h-1.200ZM226-32 233-39 240-32Z") },
  farm:{ land:true, art:far("M0 0V-7Q90-17 180-8T361-10V0Z") + barn(206) + windmillPump(118, 42) + P("M0 0v-2h361v2Z") + line(many(9, i => `M${8 + i * 9}0v-7`) + "M4-5.500h80M4-3h80" + many(8, i => `M${292 + i * 9}0v-7`) + "M288-5.500h73M288-3h73", 1.1) + P("M50-8q-8-12 4-15 10-7 18 0 10 4 3 15ZM61 0V-10h3V0Z") },
  detroit:{ art:city(196, 361, 22, 6) + P(boxes([[270, 11, 36], [284, 13, 50], [300, 11, 36], [244, 12, 30], [326, 11, 28]])) + half(plain) },
  minneapolis:{ art:city(60, 300, 28, 11) + P(boxes([[150, 14, 44], [170, 13, 48], [190, 13, 40], [214, 11, 34], [116, 12, 34]]) + "M170-48h13v-3h-13Z") + P("M0 0V-15h361V0Z") + hole(arches(0, 361, 0, 11, 12)) },
  pittsburgh:{ gold:true, art:`<g class="ink">${city(0, 361, 27, 13) + P(boxes([[172, 15, 48], [196, 12, 38], [146, 13, 36]]) + "M172-48 175-56 178-48ZM181-48 184-56 187-48Z")}</g>` + suspension(116, 246, 34, 8, x => P(`M${x - 2.5} 0V-36h5V0Z`)) },
  london:{ art:city(0, 140, 14, 4) + wheel(92, 27) + P(boxes([[222, 13, 42], [150, 72, 17], [235, 50, 15], [286, 16, 30]]) + "M220-42h17v3h-17ZM221-45h15L228.500-62ZM286-30h16l-8-5Z" + many(9, i => `M${152 + i * 7.500}-17h3l-1.500-6Z`) + many(6, i => `M${238 + i * 7.500}-15h3l-1.500-6Z`)) + `<circle cx="228.5" cy="-35" r="4.600" class="hole"/>` + city(306, 361, 13, 6) },
  stonehenge:{ land:true, art:far(HILLS) + P("M104 0 106-30h11L118 0ZM138 0 139-31h11L152 0ZM102-37h52v7h-52ZM170 0 172-36h12L186 0ZM206 0 207-37h12L222 0ZM168-44h57v7.500h-57ZM242 0 243-28h10L256 0ZM272 0 272-27h11L286 0ZM239-34h50v6.500h-50ZM64 0 66-20h10L80 0ZM304 0 306-16h10L320 0ZM28 0q2-9 14-9t14 9Z") },
  castle:{ land:true, art:far("M0 0V-16Q60-36 130-16T361-18V0Z") + P("M92 0 116-20 150-26 214-24 250-16 276 0Z") + P("M130-22V-42h6v3h4v-3h5v3h4v-3h5V-22ZM154-24V-34h44V-24ZM170-24V-58h5v3h4v-3h5v3h4v-3h5V-24ZM198-22V-44h5v3h4v-3h5v3h4v-3h5V-22ZM221-18V-30h16V-16Z") + hole("M178-50h3.500v6h-3.500ZM140-35h3v5h-3ZM207-36h3v5h-3ZM163-30h2v4h-2Z") + line("M181-58v-8", 1) + P("M181-66h9l-3 2.500 3 2.500h-9Z") },
  eiffel:{ art:city(0, 150, 13, 4) + city(212, 361, 13, 8) + P("M154 0Q172-22 177.500-58h5Q188-22 206 0H195Q189-12 180-12T165 0ZM179-58h2v-9h-2ZM175.500-60h9v3h-9ZM168-30h24v3h-24ZM160-15h40v3h-40Z") + hole("M172-15.500Q176-20 177-26.500h6Q184-20 188-15.500ZM177.300-31 179.600-52h.8L182.700-31Z") },
  colosseum:{ land:true, art:far(HILLS) + P("M100 0V-31Q108-36 132-38V-46Q180-53 236-45 256-42 262-37V0Z") + hole(arches(104, 154, 2, 10, 12) + arches(104, 154, 15, 9.5, 12) + arches(134, 122, 28, 8.5, 10)) + [40, 62, 304, 326].map((x, i) => line(`M${x} 0V-24`, 1.8) + P(`M${x - 13}-24q2-9 13-10t13 10q-13 3-26 0Z`)).join("") },
  pisa:{ land:true, art:far(HILLS) + `<g transform="rotate(5 180 0)">${P("M169 0V-54h22V0ZM173-54h14v-8h-14Z" + many(7, i => `M167.500 ${-8 - i * 7.700}h25v1.800h-25Z`)) + hole(many(6, i => arches(170, 20, 9 + i * 7.7 + 1, 4.6, 6)))}</g>` + P("M212 0V-20h70V0ZM208-20h78l-9-8h-60ZM262-28a11 11 0 0 1 22 0Z") + many(5, i => P(`M${60 + i * 16} 0q-3-20 0-30 3 10 0 30Z`)) },
  brandenburg:{ land:true, art:P("M124 0V-34h112V0ZM120-34h120v-6H120ZM138-40h84v-6h-84Z" + boxes([[92, 26, 21], [242, 26, 21]]) + "M90-21h30l-15-8ZM240-21h30l-15-8Z") + hole(many(5, i => `M${129.500 + i * 21.500}-29h15V0h-15Z`)) + P("M170-46h20v-3h-20ZM172-49q2-7 5-6v6ZM178-49q2-8 5-6v6ZM184-49v-11l3 3v8ZM185-60h1v-4h-1Z") + city(0, 88, 14, 5) + city(272, 361, 14, 7) },
  neuschwanstein:{ land:true, art:mountains + P("M126 0 150-18 214-16 240 0Z" + "M150-16V-34h50V-16ZM148-34h54l-8-9h-38ZM142-14V-42h9V-14ZM140-42h13L146.500-56ZM198-14V-48h9V-14ZM196-48h13L202.500-65ZM212-12V-30h16V-12ZM210-30h20l-10-9ZM168-40v-8h7v8ZM166-48h11L171.500-59Z") + hole("M158-28h2.500v5h-2.500ZM166-28h2.500v5h-2.500ZM174-28h2.500v5h-2.500ZM182-28h2.500v5h-2.500ZM190-28h2.500v5h-2.500ZM201-40h3v5h-3Z") + pines([[106, 18], [120, 23], [244, 22], [258, 17], [16, 24], [340, 26]]) },
  windmill:{ art:P("M0 0q90-6 180-4t181 4Z") + mill(204, 1) + mill(96, 0.62) + mill(300, 0.52) },
  parthenon:{ land:true, art:P("M70 0 96-14 262-14 290 0Z") + P("M112-14v-3h136v3ZM114-40h132v-6H114ZM112-46h136L180-61Z" + many(9, i => `M${116 + i * 15.300}-17v-23h5.600v23Z`)) + far("M0 0q34-14 76-2V0ZM284 0q40-16 77-8V0Z") },
  sagrada:{ land:true, art:city(0, 132, 15, 4) + city(228, 361, 15, 9) + P([[146, 46], [158, 55], [170, 64], [182, 64], [194, 55], [206, 46]].map(([x, h]) => `M${x} 0Q${x + 0.500} ${-h * 0.7} ${x + 4} ${-h}Q${x + 7.500} ${-h * 0.7} ${x + 8} 0Z`).join("") + box(140, 80, 18)) + hole([[150, 40], [162, 48], [174, 56], [186, 56], [198, 48], [210, 40]].map(([x, h]) => many(4, i => `M${x - 0.9} ${-h + i * 7}h1.800v4h-1.800Z`)).join("") + "M174 0v-9l6-6 6 6V0Z") },
  fjord:{ art:far("M0 0V-46L24-54 50-34 84-18 120 0ZM361 0V-50L330-60 300-36 270-26 228 0Z") + snow("M24-54 12-50l8 2 5 5 5-6 8-1ZM330-60l-12 9 8-1 4 6 6-6 8 1Z") + P(boxes([[60, 13, 10], [76, 15, 12], [94, 12, 9], [250, 14, 11], [268, 12, 9]]) + "M58-10h17L66.500-18ZM74-12h19L83.500-21ZM92-9h16L100-16ZM248-11h18L257-19ZM266-9h16L274-16Z") + ship(178, 0.75) },
  stbasil:{ land:true, art:city(0, 110, 13, 3) + P(boxes([[128, 104, 15], [134, 13, 27], [152, 13, 33], [195, 13, 33], [213, 13, 27], [171, 18, 38]]) + dome(140.5, 14, 26) + dome(158.5, 15, 32) + dome(201.5, 15, 32) + dome(219.5, 14, 26) + "M170-38h20L183-56h-6Z" + dome(180, 9, 55)) + hole("M136-20h9v1.500h-9ZM154-26h9v1.500h-9ZM197-26h9v1.500h-9ZM215-20h9v1.500h-9ZM175 0v-8a5 5 0 0 1 10 0V0Z") + P(boxes([[270, 91, 13], [284, 14, 32]]) + many(8, i => box(272 + i * 11, 6, 16)) + "M282-32h18L291-56Z") },
  mosque:{ art:city(0, 100, 10, 3) + city(262, 361, 10, 8) + P(boxes([[122, 116, 14], [142, 76, 22]]) + round(180, 46, 22) + round(148, 22, 14) + round(212, 22, 14) + round(130, 14, 14) + round(230, 14, 14) + "M179.300-44h1.400v-8h-1.400Z" + [104, 120, 236, 252].map(x => `M${x} 0V-46h4V0ZM${x - 1.200}-30h6.400v2h-6.400ZM${x - 1.200}-42h6.400v2h-6.400ZM${x}-46h4l-2-13Z`).join("")) + hole(arches(144, 72, 2, 8, 7)) },
  pyramids:{ land:true, art:far("M250 0 296-34 342 0Z") + P("M96 0 162-60 228 0ZM30 0 72-36 114 0Z") + `<path class="far" opacity=".6" d="M162-60 228 0H188ZM72-36 114 0H88Z"/>` + palm(258, 25, 3) + palm(272, 18, -2) + palm(18, 22, 2) },
  burj:{ art:city(0, 361, 21, 14) + P("M179.400-67h1.200V-50h-1.200ZM177.500-52h5V0h-5ZM174.500-42h9V0h-9ZM172-31h16V0h-16ZM168.500-21h22V0h-22ZM165-11h30V0h-30Z") + P("M96 0V-2Q98-28 118-42V0Z") + line("M95 0Q98-30 119-44V0", 1.4) + palm(46, 24, 2) + palm(316, 24, -2) },
  tajmahal:{ art:P(boxes([[92, 176, 5], [138, 84, 22], [160, 40, 27]]) + dome(180, 31, 26) + dome(149, 13, 22) + dome(211, 13, 22) + [98, 122, 234, 258].map(x => `M${x} 0 ${x + 0.600}-38h3L${x + 4.200} 0ZM${x - 0.800}-38h5.800v-1.800h-5.800Z` + round(x + 2.1, 4.6, 39.5)).join("")) + hole("M172-5v-9q1-6 8-9 7 3 8 9v9ZM145-5v-4q1-3 4-4 3 1 4 4v4ZM207-5v-4q1-3 4-4 3 1 4 4v4ZM145-14v-2q1-3 4-4 3 1 4 4v2ZM207-14v-2q1-3 4-4 3 1 4 4v2Z") + P("M40 0q-7-20 0-34 7 14 0 34ZM62 0q-6-17 0-28 6 11 0 28ZM300 0q-6-17 0-28 6 11 0 28ZM322 0q-7-20 0-34 7 14 0 34Z") },
  greatwall:{ land:true, art:mountains.replace(/<path class="snow.*/, "") + far(HILLS) + P("M0 0V-12L40-20 74-34 110-30 150-14 190-12 236-30 274-46 310-34 361-22V0Z") + P(many(23, i => { const pts = [[0, -12], [40, -20], [74, -34], [110, -30], [150, -14], [190, -12], [236, -30], [274, -46], [310, -34], [361, -22]], x = i * 16 + 3; let k = 1; while (pts[k][0] < x) k++; const [a, b] = pts[k - 1], [c, d] = pts[k], y = b + (d - b) * (x - a) / (c - a); return `M${x - 3} ${y + 4}v-8h6v8Z`; }) + "M64-26v-22h22v22ZM62-48h26v-3h-26ZM264-38v-22h21v22ZM262-60h25v-3h-25ZM144-8v-18h16v18ZM142-26h20v-3h-20Z") + hole("M70-40v-3a2 2 0 0 1 4 0v3ZM77-40v-3a2 2 0 0 1 4 0v3ZM269-52v-3a2 2 0 0 1 4 0v3ZM276-52v-3a2 2 0 0 1 4 0v3Z") },
  shanghai:{ art:city(0, 361, 23, 19) + `<circle cx="150" cy="-16" r="8"/><circle cx="150" cy="-42" r="6"/>` + P("M145 0 148.500-50h3L155 0ZM149.300-50h1.400v-17h-1.400ZM204 0 206-52 210-62 216-58 222 0ZM228 0V-44l4-7 4 7V0ZM184 0V-46l12-9V0Z") + line("M138 0 148-16M162 0 152-16", 2) + hole("M208-55h5v5h-5Z") },
  hongkong:{ art:far("M0 0V-28Q50-50 110-34T230-46T361-28V0Z") + city(0, 361, 25, 23) + P(boxes([[92, 11, 42], [214, 12, 38], [246, 13, 46]]) + "M118 0V-44L132-56V0ZM246-46l6.500-8 6.500 8Z") + `<g class="red">${junk(178)}</g>` },
  fuji:{ art:far("M66 0Q130-20 160-54q4-5 8-3l5-2 6 2 5-2 6 3Q222-20 296 0Z") + snow("M160-54q4-5 8-3l5-2 6 2 5-2 6 3 13 16-9-3-5 8-7-9-6 11-6-11-6 9-7-7-9 4Z") + pagoda(302, 4, 34) + P("M42 0 45-30h4L51 0ZM78 0 80-30h4L87 0ZM40-24h49v3.500H40ZM34-33q30 5 61 0v-3.500q-31 4-61 0ZM62-30h5v7h-5Z") },
  pagoda:{ land:true, art:far("M0 0V-18Q50-36 104-22T206-26T300-32T361-18V0Z") + P(boxes([[122, 116, 17], [140, 80, 32]]) + roof(180, 120, 15, 8) + roof(180, 84, 31, 11)) + hole("M172 0v-9a8 8 0 0 1 16 0V0ZM146-28h68v3h-68ZM138 0v-6a5 5 0 0 1 10 0V0ZM212 0v-6a5 5 0 0 1 10 0V0Z") + pines([[36, 24], [54, 18], [306, 20], [324, 27]]) },
  thai:{ art:P([[180, 60, 60], [138, 40, 34], [222, 40, 34], [102, 28, 24], [258, 28, 24]].map(([x, h, w]) => `M${x - w / 2} 0h${w}l${-w * 0.09} ${-h * 0.13}h${-w * 0.07}l${-w * 0.06} ${-h * 0.12}h${-w * 0.06}Q${x + w * 0.1} ${-h * 0.42} ${x + w * 0.055} ${-h * 0.68}L${x} ${-h * 1.06} ${x - w * 0.055} ${-h * 0.68}Q${x - w * 0.1} ${-h * 0.42} ${x - w * 0.22} ${-h * 0.25}h${-w * 0.06}l${-w * 0.06} ${h * 0.12}h${-w * 0.07}Z`).join("")) + hole(many(4, i => `M${168 + i * 0.9} ${-9 - i * 6}h${24 - i * 1.8}v1.300h${-24 + i * 1.8}Z`)) + palm(48, 34, 4) + palm(68, 24, -2) + palm(314, 32, -4) },
  singapore:{ art:city(0, 112, 32, 9) + P([[136, 0], [170, 0], [204, 0]].map(([x]) => `M${x - 2} 0 ${x + 2}-46h10L${x + 16} 0h-6L${x + 8}-24 ${x + 5} 0Z`).join("") + "M118-49q60-5 118-2 4 1 2 4-60 4-112 2-8-1-8-4Z") + P("M256 0q-10-14-4-22 3 8 8 12-3-14 4-22 4 8 6 20 3-14 12-20 2 12-3 24 6-6 10-6-1 10-9 14Z") + city(306, 361, 14, 5) },
  petronas:{ art:city(0, 361, 25, 27) + P([163, 197].map(x => `M${x - 8} 0V-36h16V0ZM${x - 6}-36h12v-9h-12ZM${x - 4}-45h8v-7h-8ZM${x - 3}-52h6L${x}-60ZM${x - 0.500}-58h1v-9h-1Z`).join("") + "M170-27h20v3h-20Z") + line("M180-25 172-12M180-25 188-12", 1.2) + palm(60, 25, 2) + palm(300, 25, -2) },
  volcano:{ art:far("M60 0Q140-16 170-54l6-4 8 1 6 4Q222-16 300 0Z") + palm(28, 44, 8) + palm(52, 30, -3) + palm(326, 42, -8) + P("M0 0q40-8 84 0ZM280 0q40-8 81-2V0Z") },
  sydney:{ art:line("M160-14Q240-68 322-14M160-14Q240-52 322-14", 2) + line(many(19, i => { const x = 168 + i * 8, t = (x - 160) / 162, u = 4 * t * (1 - t); return `M${x} ${-14 - u * 27}V-12M${x} ${-14 - u * 19}l4 ${-u * 4}`; }), 0.9) + P("M110-14h251v3H110Z" + boxes([[152, 9, 24], [321, 9, 24]])) + city(334, 361, 17, 5) + P("M34 0v-6h112v6ZM42-6Q44-32 74-44 72-22 66-6ZM68-6Q72-28 96-38 95-20 89-6ZM92-6Q95-22 113-30 112-16 107-6ZM112-6Q124-10 134-24 138-14 134-6Z") + line("M66-6Q72-22 74-43M89-6Q94-20 96-37M107-6Q111-16 113-29", 0.9, 'class="hole"') },
  uluru:{ land:true, art:P("M56 0Q70-22 92-28 130-37 180-35 238-37 268-27 292-18 304 0Z") + line("M100-24q-4 10-6 20M126-28q-2 12-6 22M154-30q0 12-4 26M184-30q2 14 0 24M214-29q4 12 4 24M242-26q6 12 8 20", 1, 'class="hole"') + line("M26 0v-8M36 0v-5M330 0v-7M342 0v-5", 1) + P("M19-8q7-10 14 0ZM31-5q5-7 10 0ZM324-7q6-9 12 0ZM337-5q5-7 10 0Z") },
  toronto:{ art:city(0, 361, 25, 15) + P("M176 0 178.800-40h2.400L184 0ZM171-42q9-5 18 0l-3 5h-12ZM175-46h10v3h-10ZM179.300-46h1.400v-21h-1.400ZM196 0q2-17 22-17t22 17Z" + boxes([[110, 13, 38], [128, 11, 44], [146, 12, 34], [250, 13, 36]])) + line("M203-11q15-9 30 0", 1, 'class="hole"') },
  frontenac:{ art:P("M70 0Q100-14 130-15h110Q276-12 300 0Z") + P(boxes([[118, 124, 25], [160, 38, 42]]).replaceAll(" 0v", " -8v") + "M156-50h46L190-66h-22ZM114-33h32l-8-12h-16ZM214-33h32l-8-12h-16ZM110-8v-28h13v28ZM108-36h17l-8.500-13ZM238-8v-28h13v28ZM236-36h17l-8.500-13Z") + hole(many(9, i => `M${128 + i * 12}-28h3v5h-3ZM${128 + i * 12}-19h3v5h-3Z`) + many(3, i => `M${167 + i * 10}-43h3v5h-3Z`)) + city(0, 70, 9, 4) + pines([[320, 26], [338, 34], [352, 22]]) },
  chichen:{ land:true, art:P(many(8, i => `M${108 + i * 7.2} ${-i * 5.6}h${144 - i * 14.4}v-5.600h${-144 + i * 14.4}Z`) + "M162-44.800h36v-12h-36ZM159-56h42v-3.500h-42Z") + hole("M172 0 175-44.800h10L188 0ZM176-46h8v8h-8Z") + line(many(10, i => `M173 ${-3 - i * 4.400}h14`), 1) + palm(44, 34, 4) + palm(70, 24, -3) + palm(298, 26, 2) + palm(322, 36, -4) },
  rio:{ art:far("M150 0Q190-10 212-38q8-14 20-14 14 0 22 16 14 28 40 36Z") + P("M0 0V-8Q40-14 64-32l10-6h7l10 6Q120-10 170 0Z") + P("M75.500-38h4v-14h-4ZM64-55h27v3.200h-27Z") + `<circle cx="77.5" cy="-57.500" r="2.300"/>` + palm(330, 38, -5) + palm(348, 27, 3) + city(170, 210, 7, 3) + ship(268, 0.4) },
  obelisk:{ land:true, art:city(0, 361, 25, 8) + P("M174 0 176-55 180-64 184-55 186 0ZM168 0v-5h24v5Z") + many(4, i => P(`M${132 + i * 30}0v-12h2v12Z`) + `<circle cx="${133 + i * 30}" cy="-16" r="7"/>`) },
  machupicchu:{ land:true, art:far("M0 0V-30L40-44 74-26 110-14 150-10V0ZM361 0V-34L330-46 300-28 260-14 230-8V0Z") + P("M124 0Q146-14 160-40 168-60 180-61 192-60 202-38 214-14 240 0Z") + P(many(5, i => `M${60 + i * 9} ${-i * 3.6}h${240 - i * 18}v-3.600h${-240 + i * 18}Z`)) + hole(many(4, i => `M${68 + i * 9} ${-3.4 - i * 3.6}h${224 - i * 18}v.9h${-224 + i * 18}Z`)) + P("M100-17v-8h12v8ZM98-25h16l-8-7ZM122-17v-6h12v6ZM232-17v-8h13v8ZM230-25h17l-8.500-7ZM252-17v-6h10v6Z") },
  tablemountain:{ art:far("M0 0V-6L40-16 66-38 80-42 262-43 278-38 292-22 318-32 336-20 361-10V0Z") + city(70, 290, 14, 7) + P("M0 0v-3h361v3Z") },
  savanna:{ land:true, art:far("M90 0Q150-12 172-34 188-42 206-35 232-12 300 0Z") + snow("M172-34q16-8 34-1l8 8-9-1-6 5-8-6-8 6-8-6-9 2Z") + acacia(64, 48) + acacia(312, 36) + acacia(126, 18) + at(236, 0, 0.62, giraffe) },
  dunes:{ land:true, art:far("M0 0V-16Q60-40 120-18 170-34 220-14T361-22V0Z") + P("M0 0Q70-22 128-8 190-22 252-6 310-20 361-8V0Z") + palm(36, 38, 4) + palm(56, 28, -3) + P(boxes([[288, 11, 42], [270, 60, 15]]) + "M286-42h15v3h-15ZM290-42h7v-9h-7Z" + round(293.5, 7, 51) + round(316, 18, 15)) },
};
function capitolSmall(x) { return at(x, 0, 0.42, capitol(0)); }
function balloon(x, y, s) { return at(x, y, s, P("M0-26C-15-26-17-10-10-2L-4 6H4L10-2C17-10 15-26 0-26ZM-3.500 9h7v5h-7Z") + line("M-4 6-3 9M4 6 3 9", 0.7) + line("M-6-24.500Q-10-10-3 5M6-24.500Q10-10 3 5", 1.4, 'class="hole"')); }
function barn(x) { return P(`M${x - 26} 0V-20l7-12 19-9 19 9 7 12V0Z` + `M${x + 32} 0V-42a8 8 0 0 1 16 0V0Z`) + hole(`M${x - 9} 0v-15h18V0ZM${x - 4}-30h8v7h-8Z`) + line(`M${x - 9} 0 ${x + 9}-15M${x + 9} 0 ${x - 9}-15`, 1.4) + line(`M${x + 32}-12h16M${x + 32}-22h16M${x + 32}-32h16`, 0.8, 'class="hole"'); }
function mill(x, s) { return at(x, -2, s, P("M-11 0-7-36H7L11 0ZM-8-36Q-7-45 0-46 7-45 8-36ZM-15-14h30v2.500h-30Z") + hole("M-3 0v-9h6v9ZM-2-24h4v5h-4Z") + `<g transform="translate(0 -39) rotate(24)">` + many(4, i => `<g transform="rotate(${i * 90})"><path d="M-.7 0h1.400v-27h-1.400ZM1-6h5.500v-20H1Z"/><path class="hole" d="M2-8.500h3.500v-2.500H2ZM2-13.500h3.500V-16H2ZM2-18.500h3.500V-21H2Z"/></g>`) + "</g>"); }
function junk(x) { return at(x, 1, 1, P("M-26-8q4 2 10 2h30q8 0 14-7l-6 14h-40ZM-14-9Q-18-26-11-38 0-32 1-9ZM4-9Q2-30 9-46 22-36 20-9ZM-20-9q-3-10-1-17 5 6 5 17Z") + line("M-15-16H0M-15-23H-2M5-17h15M5-25h14M6-33h11", 0.9, 'class="hole"')); }
function half(tower) { return suspension(74, 172, 54, 13, tower); }

// ─── Which one is yours ───
// Cities first. The last number is how many miles around the city still count.
const CITIES = [
  ["newyork",40.8,-73.97,45], ["boston",42.36,-71.06,30], ["philadelphia",39.95,-75.16,35], ["washington",38.9,-77.04,35], ["pittsburgh",40.44,-80,40], ["atlanta",33.75,-84.39,45],
  ["miami",25.79,-80.17,45], ["rocket",28.45,-81,55], ["rocket",29.65,-95.25,55], ["rocket",34.73,-86.59,40], ["nashville",36.16,-86.78,40], ["steamboat",35.14,-90.05,45], ["neworleans",29.95,-90.07,60],
  ["chicago",41.88,-87.63,50], ["detroit",42.33,-83.05,40], ["minneapolis",44.97,-93.26,40], ["stlouis",38.63,-90.2,45], ["dallas",32.78,-96.8,50], ["austin",30.27,-97.74,35], ["alamo",29.43,-98.49,40],
  ["vegas",36.13,-115.16,40], ["losangeles",34.05,-118.25,60], ["palms",32.75,-117.15,50], ["palms",34.42,-119.7,40], ["goldengate",37.79,-122.42,60], ["halfdome",37.75,-119.55,110], ["seattle",47.61,-122.33,40],
  ["toronto",43.65,-79.38,60], ["frontenac",46.81,-71.21,90], ["frontenac",45.5,-73.57,40],
  ["london",51.5,-0.12,45], ["castle",55.95,-3.19,150], ["pisa",43.72,10.4,55], ["brandenburg",52.52,13.4,60], ["shanghai",31.23,121.48,70], ["hongkong",22.3,114.17,40], ["sydney",-33.86,151.21,120], ["tablemountain",-33.93,18.42,150], ["rio",-22.91,-43.2,150],
];
const spread = o => Object.fromEntries(Object.entries(o).flatMap(([scene, codes]) => codes.split(" ").map(c => [c, scene])));
const STATES = spread({
  pines:"NY MN WI", farm:"PA OH IN IL IA MO KS NE ND OK KY", vermont:"VT NH", lighthouse:"ME MA RI CT NJ DE MD", washington:"DC", blueridge:"VA WV NC TN AR", palms:"SC FL", atlanta:"GA", rocket:"AL", steamboat:"MS",
  neworleans:"LA", mackinac:"MI", texas:"TX", badlands:"SD", rockies:"CO MT ID", devilstower:"WY", arch:"UT", desert:"AZ NV", balloons:"NM", halfdome:"CA", hood:"OR", rainier:"WA", hawaii:"HI", denali:"AK",
});
const COUNTRIES = spread({
  rockies:"CA CL NP BT AT CH LI SI", stonehenge:"GB", castle:"IE CZ SK LU PL HU RO HR LT LV", eiffel:"FR MC", colosseum:"IT VA SM", neuschwanstein:"DE", windmill:"NL BE DK", parthenon:"GR CY", sagrada:"ES AD", lisbon:"PT", fjord:"NO SE FI IS EE", stbasil:"RU",
  mosque:"TR AZ BA AL XK", pyramids:"EG SD", burj:"AE QA BH KW", dunes:"MA DZ TN LY SA OM JO MR ML NE TD YE IQ IR", tajmahal:"IN PK BD", greatwall:"CN MN", hongkong:"HK MO", fuji:"JP", pagoda:"KR KP TW", thai:"TH KH LA MM VN LK", singapore:"SG", petronas:"MY BN",
  volcano:"PH ID PG FJ", uluru:"AU", hood:"NZ", chichen:"MX GT BZ HN SV", rio:"BR", obelisk:"AR UY", machupicchu:"PE BO EC CO", tablemountain:"ZA", savanna:"KE TZ UG RW NA BW ZW ZM MZ MW ET SS SN GH NG CI CM",
  palms:"IL CR PA NI CU JM DO PR HT BS BB TT LC VI VG KY AW CW BM MV MU SC",
});
// How many miles apart two places are
const miles = (a, b, c, d) => { const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 7918 * Math.asin(Math.sqrt(h)); };

export function sceneFor(loc) {
  if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lon)) return "water";
  const cities = CITIES.map(([scene, lat, lon, reach]) => ({ scene, reach, away:miles(loc.lat, loc.lon, lat, lon) })).sort((a, b) => a.away - b.away);
  const inCity = cities.find(c => c.away <= c.reach);
  if (inCity) return inCity.scene;
  const state = /^US-/.test(loc.region || "") && STATES[loc.region.slice(3)];
  if (state) return state;
  if (loc.country) return COUNTRIES[loc.country] || (cities[0].away < 300 ? cities[0].scene : "water");
  return cities[0].away < 300 ? cities[0].scene : "water";
}

export const Landmark = ({ scene, y }) => <g className={"landmark" + (SCENES[scene].red ? " red" : SCENES[scene].gold ? " gold" : "")} transform={`translate(0 ${y}) scale(1 .95)`} dangerouslySetInnerHTML={{ __html:SCENES[scene].art }} />;
export const hasDrawing = scene => !!SCENES[scene];
export const middle = scene => SCENES[scene]?.mid; // where the low sun and the moon go, when it isn't the usual spot
export const onLand = scene => !!SCENES[scene]?.land;
export const allScenes = Object.keys(SCENES);
