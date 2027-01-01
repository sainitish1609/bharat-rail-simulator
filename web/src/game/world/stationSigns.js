// Station signage atlas (docs/STATION_REALISM_PLAN.md S1). Every sign of one
// station — the yellow name boards, the round tricolour tertiary boards, the
// platform number boards, direction signs, the food-stall board — is drawn into
// ONE canvas, and every sign is a quad whose UVs point into it. The quads are
// merged by ModelBuilder (material key 'signs'), so all the signs of a station
// cost a single draw call (the classic station used ~40 separate board meshes).
//
// Sign colours follow the Railway Board signage booklet (March 2023): dark blue
// with white for train-boarding/direction, dark blue with yellow for Way Out.
// The Hindi wording of direction signs and the food/brake-test boards is the
// game's own (labelled in the plan); English in Helvetica, Hindi in the system
// Devanagari font (nothing downloaded).
import * as THREE from 'three';
import { drawStationBoard, DEVANAGARI, REGIONAL_FONTS } from './textures.js';
import { boardNames, amenitiesFor } from '../routes/stationRules.js';
import { seededRandom } from './geometry.js';
import { cultureFor, drawMural, drawFloor } from './stationCulture.js';

const W = 2048;
const SANS = 'Helvetica, Arial, sans-serif';
const NAVY = '#0b2a5b';

// Rooms and amenities (Realistic look): Hindi · English, with the state's own script above where the game knows the word.
// Common signboard words, written by the game; the spellings have not been checked by a native reader.
const ROOM_NAMES = {
  waiting: ['प्रतीक्षालय', 'WAITING HALL', { telu: 'వేచి ఉండు గది', deva: 'प्रतीक्षालय', beng: 'প্রতীক্ষালয়', taml: 'காத்திருப்பு அறை' }],
  master: ['स्टेशन मास्टर', 'STATION MASTER', { telu: 'స్టేషన్ మాస్టర్', deva: 'स्टेशन मास्तर', beng: 'স্টেশন মাস্টার', taml: 'நிலைய அதிகாரி' }],
  booking: ['टिकट घर', 'TICKETS', { telu: 'టికెట్లు', deva: 'तिकीट घर', beng: 'টিকিট ঘর', taml: 'பயணச்சீட்டு' }],
  cloak: ['क्लोक रूम', 'CLOAK ROOM', { telu: 'క్లోక్ రూమ్', deva: 'सामान घर', beng: 'ক্লোক রুম', taml: 'பொருள் வைப்பறை' }],
  food: ['जलपान गृह', 'REFRESHMENTS', { telu: 'ఫలహారశాల', deva: 'उपहारगृह', beng: 'জলখাবার', taml: 'சிற்றுண்டி' }],
  police: ['रेलवे पुलिस · 139', 'RAILWAY POLICE', { telu: 'రైల్వే పోలీసు', deva: 'रेल्वे पोलीस', beng: 'রেল পুলিশ', taml: 'ரயில்வே காவல்' }],
  books: ['पुस्तक भंडार', 'BOOK STALL', { telu: 'పుస్తకాలు', deva: 'पुस्तके', beng: 'বইয়ের দোকান', taml: 'புத்தகங்கள்' }],
  aid: ['प्राथमिक चिकित्सा', 'FIRST AID', { telu: 'ప్రథమ చికిత్స', deva: 'प्रथमोपचार', beng: 'প্রাথমিক চিকিৎসা', taml: 'முதலுதவி' }],
};
const PLATFORM_WORD = { telu: 'ప్లాట్‌ఫారం', beng: 'প্ল্যাটফর্ম', taml: 'நடைமேடை', gujr: 'પ્લેટફોર્મ', knda: 'ಪ್ಲಾಟ್‌ಫಾರ್ಮ್', orya: 'ପ୍ଲାଟଫର୍ମ', deva: 'फलाट' };
const YELLOW = '#f5c518';

/** White pictograms on the blue plates, drawn in a 100 × 100 box. */
const ICON = {
  waiting: (g) => { g.fillRect(20, 58, 46, 8); g.fillRect(20, 30, 8, 52); g.fillRect(58, 58, 8, 24); dotAt(g, 44, 24, 9); g.fillRect(36, 34, 16, 26); },
  master: (g) => { dotAt(g, 50, 32, 14); g.fillRect(32, 12, 36, 9); g.fillRect(26, 20, 48, 5); tri(g, [[22, 88], [78, 88], [70, 52], [30, 52]]); },
  booking: (g) => { g.fillRect(14, 30, 72, 40); cut(g, 14, 50, 8); cut(g, 86, 50, 8); },
  cloak: (g) => { g.fillRect(18, 38, 64, 42); g.fillRect(36, 24, 6, 16); g.fillRect(58, 24, 6, 16); g.fillRect(36, 22, 28, 6); },
  food: (g) => { g.fillRect(24, 40, 40, 34); g.fillRect(18, 78, 56, 6); g.lineWidth = 6; g.beginPath(); g.arc(66, 55, 11, -1.3, 1.3); g.stroke(); for (const x of [34, 46, 58]) g.fillRect(x - 2, 18, 4, 16); },
  police: (g) => tri(g, [[50, 10], [84, 24], [80, 60], [50, 90], [20, 60], [16, 24]]),
  books: (g) => { g.fillRect(14, 26, 33, 50); g.fillRect(53, 26, 33, 50); g.fillRect(14, 78, 72, 6); },
  aid: (g) => { g.fillRect(40, 14, 20, 72); g.fillRect(14, 40, 72, 20); },
  way: (g) => { g.fillRect(12, 43, 46, 14); tri(g, [[54, 20], [90, 50], [54, 80]]); },
  water: (g) => { g.fillRect(30, 20, 40, 12); g.fillRect(44, 10, 12, 20); g.fillRect(58, 30, 12, 18); tri(g, [[64, 54], [74, 74], [64, 84], [54, 74]]); },
  toilet: (g) => { for (const x of [30, 70]) dotAt(g, x, 20, 10); g.fillRect(20, 33, 20, 30); g.fillRect(22, 62, 7, 26); g.fillRect(31, 62, 7, 26); tri(g, [[70, 32], [88, 68], [52, 68]]); g.fillRect(62, 66, 6, 22); g.fillRect(72, 66, 6, 22); g.fillRect(48, 10, 3, 80); },
  stairs: (g) => { for (let i = 0; i < 4; i++) g.fillRect(14 + i * 18, 76 - i * 18, 74 - i * 18, 12); },
};
const dotAt = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const tri = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const cut = (g, x, y, r) => { const c = g.fillStyle; g.fillStyle = NAVY; dotAt(g, x, y, r); g.fillStyle = c; };

/** A blue plate with a pictogram on the left and the words in up to three scripts (local script, Hindi, English). */
function drawAmenity(g, r, icon, lines, { bg = NAVY, fg = '#ffffff', right = false } = {}) {
  g.fillStyle = bg;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.strokeStyle = fg;
  g.lineWidth = 3;
  g.strokeRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10);
  const s = r.h - 26;
  const ix = right ? r.x + r.w - s - 13 : r.x + 13;
  g.save();
  g.translate(ix, r.y + 13);
  g.scale(s / 100, s / 100);
  g.fillStyle = g.strokeStyle = fg;
  ICON[icon]?.(g);
  g.restore();
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const x0 = right ? r.x + 12 : r.x + s + 28;
  const w = r.w - s - 46;
  const H = r.h - 22;
  lines.forEach(([text, font], i) => fitText(g, text, font, Math.min(H / lines.length, 58) * 0.84, x0 + w / 2, r.y + 11 + (H * (i + 0.5)) / lines.length + 1, w));
}

const URDU = { ramagundam: 'راماگنڈم', secunderabad: 'سکندرآباد' };

/** Pierced screens, the welcome board, the gateway's name, the picture of cranes at dusk and the blue direction totem. */
function drawExtras(g, rects, { names: [en, hi, rg, font], platforms }) {
  for (const [key, bar, gapCol] of [['jaaliW', '#e2dfd5', '#4c4f50'], ['jaaliB', '#a85c3a', '#2c1a12']]) {
    const r = rects[key];
    g.fillStyle = gapCol;
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = bar;
    g.lineWidth = 11;
    const c = 64;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { // a basket weave of short bars
      const [x, y] = [r.x + i * c, r.y + j * c];
      g.beginPath();
      for (const t of [6, 32, 58]) { if ((i + j) % 2) { g.moveTo(x + t, y); g.lineTo(x + t, y + c); } else { g.moveTo(x, y + t); g.lineTo(x + c, y + t); } }
      g.stroke();
    }
    g.strokeRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let r = rects.welcome;
  g.fillStyle = '#16306e';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.strokeRect(r.x + 5, r.y + 5, r.w - 10, r.h - 10);
  g.fillStyle = '#b3261e';
  g.beginPath();
  g.arc(r.x + 84, r.y + 81, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = 6;
  for (const q of [50, 20]) { g.beginPath(); g.arc(r.x + 84, r.y + 81, q - 4, 0, Math.PI * 2); g.stroke(); }
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(r.x + 84 + Math.cos(a) * 17, r.y + 81 + Math.sin(a) * 17); g.lineTo(r.x + 84 + Math.cos(a) * 45, r.y + 81 + Math.sin(a) * 45); g.stroke(); }
  g.fillStyle = '#fff';
  const lines = [...(rg && font === REGIONAL_FONTS.telu ? [[`${rg} రైల్వే స్టేషన్‌కు స్వాగతం`, font]] : []), [`${hi} रेलवे स्टेशन पर आपका स्वागत है`, DEVANAGARI], [`Welcome to ${en} Railway Station`, SANS]];
  lines.forEach(([t, f], i) => fitText(g, t, f, (128 / lines.length) * 0.76, r.x + 570, r.y + 15 + (132 * (i + 0.5)) / lines.length, 830));
  r = rects.gateName;
  g.fillStyle = '#f1efe8';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = '#8e2a20';
  fitText(g, `${en.toUpperCase()}  Railway Station`, 'Georgia, serif', 58, r.x + r.w / 2, r.y + 42, r.w - 60);
  // demoiselle cranes over a town of chimneys, in flat shapes
  r = rects.cranes;
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  const sky = g.createLinearGradient(0, r.y, 0, r.y + r.h);
  sky.addColorStop(0, '#b9c8c4');
  sky.addColorStop(0.55, '#e8cda2');
  sky.addColorStop(1, '#d98a4a');
  g.fillStyle = sky;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = 'rgba(255,250,238,0.75)';
  for (const [x, y, s] of [[150, 60, 30], [480, 90, 24], [800, 50, 34]]) for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(r.x + x + k * s, r.y + y + (k % 2) * 6, s, s * 0.5, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#9c3322';
  const rnd = seededRandom(19);
  for (let x = 0; x < r.w; x += 24) g.fillRect(r.x + x, r.y + r.h - 16 - rnd() * 34, 18, 60);
  for (const x of [300, 330, 640, 675]) { g.fillRect(r.x + x, r.y + r.h - 120, 12, 120); g.fillStyle = '#4c7a3a'; g.beginPath(); g.arc(r.x + x - 50, r.y + r.h - 24, 20, 0, 7); g.fill(); g.fillStyle = '#9c3322'; }
  for (const [x, y, s, t] of [[190, 120, 1, 0], [430, 170, 0.8, 0.3], [690, 110, 1.05, -0.2], [880, 180, 0.75, 0.15]]) {
    g.save();
    g.translate(r.x + x, r.y + y);
    g.rotate(t);
    g.scale(s, s);
    g.fillStyle = '#f7f3e8';
    g.beginPath();
    g.ellipse(0, 0, 46, 14, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#1f1d1c';
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(40, -3); g.quadraticCurveTo(72, -4, 92, -18); g.stroke();
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-40, 3); g.lineTo(-104, 12); g.moveTo(-40, 6); g.lineTo(-102, 20); g.stroke();
    for (const q of [1, -0.72]) {
      g.fillStyle = '#f7f3e8';
      g.beginPath(); g.moveTo(-18, 0); g.quadraticCurveTo(-30, -56 * q, 4, -84 * q); g.quadraticCurveTo(22, -40 * q, 22, 0); g.fill();
      g.fillStyle = '#1f1d1c';
      for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-14 + k * 7, -58 * q); g.lineTo(-44 + k * 14, (-112 + k * 4) * q); g.lineTo(-6 + k * 7, -62 * q); g.fill(); }
    }
    g.fillStyle = '#1f1d1c';
    g.beginPath(); g.moveTo(90, -24); g.lineTo(116, -20); g.lineTo(91, -14); g.fill();
    g.restore();
  }
  g.restore();
  // totem: orange head, then pictograms with arrows
  r = rects.totem;
  g.fillStyle = '#1b3f86';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = '#ef7d1e';
  g.fillRect(r.x, r.y, r.w, 92);
  g.fillStyle = '#fff';
  fitText(g, 'सूचना · INFORMATION', DEVANAGARI, 34, r.x + r.w / 2, r.y + 48, r.w - 30);
  const last = platforms.at(-1).id.split(' ').at(-1);
  const rows = [['way', `1 – ${last}`, 'PLATFORMS'], ['booking', 'टिकट घर', 'TICKETS'], ['waiting', 'प्रतीक्षालय', 'WAITING HALL'], ['water', 'पेयजल', 'WATER'], ['toilet', 'शौचालय', 'TOILETS'], ['food', 'जलपान', 'FOOD'], ['aid', 'चिकित्सा', 'FIRST AID'], ['stairs', 'पुल', 'FOOTBRIDGE']];
  rows.forEach(([ic, a, bt], i) => {
    const y = r.y + 104 + i * 79;
    g.fillStyle = 'rgba(255,255,255,0.35)';
    if (i) g.fillRect(r.x + 14, y - 5, r.w - 28, 2);
    g.save();
    g.translate(r.x + 20, y + 7);
    g.scale(0.56, 0.56);
    g.fillStyle = g.strokeStyle = '#fff';
    ICON[ic]?.(g);
    g.restore();
    g.fillStyle = '#fff';
    fitText(g, a, DEVANAGARI, 32, r.x + 195, y + 20, 200);
    fitText(g, bt, SANS, 24, r.x + 195, y + 52, 200);
  });
}

/** Shelf packer: rects in canvas pixels. */
function packer() {
  let x = 0;
  let y = 0;
  let rowH = 0;
  return (w, h) => {
    if (x + w > W) {
      x = 0;
      y += rowH + 4;
      rowH = 0;
    }
    const r = { x, y, w, h };
    x += w + 4;
    rowH = Math.max(rowH, h);
    return r;
  };
}

function fitText(g, text, font, size, cx, cy, maxW, weight = 'bold') {
  let px = size;
  g.font = `${weight} ${px}px ${font}`;
  while (g.measureText(text).width > maxW && px > 12) {
    px -= 2;
    g.font = `${weight} ${px}px ${font}`;
  }
  g.fillText(text, cx, cy);
}

function drawPlate(g, r, bg, lines) {
  g.fillStyle = bg;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.strokeRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach(([text, font, size, color], i) => {
    g.fillStyle = color;
    fitText(g, text, font, size, r.x + r.w / 2, r.y + (r.h * (i + 0.5)) / lines.length + 2, r.w - 30);
  });
}


// --- ST3: coach guidance display boards (docs/STATION_REALISM_PLAN.md §12). The RDSO specification
// describes the board as a single-colour display of where each coach of the train due at that platform
// will stop. Which train, its number and its coach order are the game's own (no standard rake order is
// published): one train per platform, picked from three common kinds of rake.
const RAKES = [
  // Mail/Express: end-on generators, unreserved, sleeper, AC 3-tier, pantry, AC 2-tier, AC first, guard's van
  ['EOG', 'GEN', 'GEN', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'A1', 'A2', 'H1', 'GEN', 'GEN', 'SLR'],
  // all-AC (Rajdhani style)
  ['EOG', 'H1', 'A1', 'A2', 'A3', 'A4', 'PC', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'EOG'],
  // chair car (Shatabdi style)
  ['EOG', 'E1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'EOG'],
];
const PREFIX = ['12', '12', '22', '20', '11'];
const hash = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483647 || 1;
};

/** For each platform of a station with coach guidance boards: { train: '12345', codes: [...] } (codes from the first board on). */
export function coachGuidance(station) {
  if (!amenitiesFor(station.category ?? null).indicators) return {};
  const out = {};
  for (const pf of station.layout.platforms) {
    const r = seededRandom(hash(`st3:${station.id}:${pf.id}`));
    const rake = RAKES[Math.floor(r() * RAKES.length)];
    const train = PREFIX[Math.floor(r() * PREFIX.length)] + String(100 + Math.floor(r() * 900));
    out[pf.id] = { train, codes: r() < 0.5 ? rake : [...rake].reverse() };
  }
  return out;
}

/** Amber LED-matrix text on a black face: a dot grid drawn over the glyphs. */
function drawLed(g, r, text, size) {
  g.fillStyle = '#0b0b0b';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffb21a';
  fitText(g, text, SANS, size, r.x + r.w / 2, r.y + r.h / 2 + 2, r.w - 14);
  g.fillStyle = 'rgba(11,11,11,0.55)'; // gaps between the LEDs
  for (let x = r.x; x < r.x + r.w; x += 6) g.fillRect(x, r.y, 2, r.h);
  for (let y = r.y; y < r.y + r.h; y += 6) g.fillRect(r.x, y, r.w, 2);
}

/**
 * Builds the atlas for one station. `station` is a built station (buildRoute) with name, hindi,
 * regional, regionalScript, msl, layout, and optional food / signature.
 * → { texture, rects: { board, disc, clock, pf:{id}, way, wait, book, food?, brake? } }
 */
export function buildSignAtlas(station, { look = false } = {}) {
  const names = boardNames(station.name, station.hindi);
  const board = drawStationBoard(names.hi, names.en, station.regional, station.regionalScript, station.msl);
  const pack = packer();
  const rects = { pf: {} };
  rects.board = pack(board.width, board.height);
  rects.disc = pack(512, 512);
  rects.clock = pack(256, 256);
  for (const pf of station.layout.platforms) rects.pf[pf.id] = pack(256, 256);
  rects.way = pack(512, 128);
  rects.wait = pack(512, 128);
  rects.book = pack(512, 128);
  if (station.food) rects.food = pack(1024, 256);
  if (station.signature === 'igatpuri') rects.brake = pack(512, 256);
  const cg = coachGuidance(station);
  rects.cg = {};
  rects.cgTrain = {};
  for (const [pfId, { codes }] of Object.entries(cg)) {
    rects.cgTrain[pfId] = pack(192, 96);
    for (const code of codes) rects.cg[code] ??= pack(192, 96);
  }
  const culture = cultureFor(station);
  const reg = station.regional && station.regional !== station.hindi ? station.regionalScript : null;
  const short = (x) => String(x ?? '').replace(/\s*(Junction|Jn\.?|जंक्शन|जं\.?|జంక్షన్|जंक्शन|জংশন|சந்திப்பு)\s*$/i, '').trim();
  if (look) {
    for (let k = 0; k < 3; k++) rects[`mural${k}`] = pack(1016, 381);
    rects.floorArt = pack(512, 512);
    rects.roofName = pack(1532, 150); // yellow board along the end of the platform roof
    rects.bigName = pack(1532, 150); // blue board on top of the building
    for (const k of Object.keys(ROOM_NAMES)) rects[`rm_${k}`] = pack(508, 112);
    for (const k of ['water', 'toilet', 'stairs']) rects[k] = pack(508, 112);
    rects.keep = pack(1016, 84); // painted on the floor along the edge
    for (const k of ['name_en', 'name_hi', 'name_rg']) rects[k] = pack(680, 120);
    for (const k of ['jaaliW', 'jaaliB']) rects[k] = pack(256, 256);
    rects.welcome = pack(1016, 162);
    rects.gateName = pack(1016, 82);
    rects.cranes = pack(1016, 294);
    rects.name_ur = pack(680, 120);
    rects.totem = pack(320, 752);
    rects.pfCol = {};
    for (const pf of station.layout.platforms) rects.pfCol[pf.id] = pack(256, 340);
  }
  const H = Math.max(...Object.values(rects).flatMap((r) => (r.w ? [r.y + r.h] : Object.values(r).map((q) => q.y + q.h))));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Math.ceil(H / 64) * 64;
  const g = c.getContext('2d');

  g.drawImage(board, rects.board.x, rects.board.y);

  // tertiary board: round, the national flag's colours (RB booklet); name layout in the bands is the game's
  {
    const r = rects.disc;
    const cx = r.x + 256;
    const cy = r.y + 256;
    g.save();
    g.beginPath();
    g.arc(cx, cy, 250, 0, Math.PI * 2);
    g.clip();
    const bands = ['#ff9933', '#ffffff', '#138808'];
    bands.forEach((col, i) => {
      g.fillStyle = col;
      g.fillRect(r.x, r.y + (512 * i) / 3, 512, 512 / 3 + 1);
    });
    g.restore();
    g.lineWidth = 12;
    g.strokeStyle = NAVY;
    g.beginPath();
    g.arc(cx, cy, 244, 0, Math.PI * 2);
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = NAVY;
    fitText(g, names.hi, DEVANAGARI, 64, cx, r.y + 112, 330);
    fitText(g, names.en.toUpperCase(), SANS, 62, cx, cy + 4, 440);
    if (station.regional && station.regional !== station.hindi) {
      g.fillStyle = '#ffffff';
      fitText(g, station.regional, REGIONAL_FONTS[station.regionalScript] ?? DEVANAGARI, 58, cx, r.y + 400, 330);
    }
  }

  // clock face (platform clocks and the signature towers): Roman-free, plain IR-style dial
  {
    const r = rects.clock;
    const cx = r.x + 128;
    const cy = r.y + 128;
    g.fillStyle = '#f8f6ee';
    g.fillRect(r.x, r.y, 256, 256);
    g.strokeStyle = '#111';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r0 = i % 5 === 0 ? 96 : 108;
      g.lineWidth = i % 5 === 0 ? 8 : 3;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
      g.lineTo(cx + Math.sin(a) * 118, cy - Math.cos(a) * 118);
      g.stroke();
    }
    const hand = (a, len, w) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len);
      g.stroke();
    };
    hand((10.17 / 12) * Math.PI * 2, 62, 10); // 10:10
    hand((2 / 12) * Math.PI * 2, 92, 6);
  }

  // platform number boards: 25 × 25 in, white on dark blue
  for (const pf of station.layout.platforms) {
    const r = rects.pf[pf.id];
    const ids = pf.id.split(' ');
    drawPlate(g, r, NAVY, [[ids.join(' | '), SANS, ids.length > 1 ? 104 : 170, '#ffffff']]);
  }
  drawPlate(g, rects.way, NAVY, [['निकास  ·  WAY OUT', DEVANAGARI, 60, '#ffd21f']]);
  drawPlate(g, rects.wait, NAVY, [['प्रतीक्षालय  ·  WAITING HALL', DEVANAGARI, 56, '#ffffff']]);
  drawPlate(g, rects.book, NAVY, [['टिकट घर  ·  BOOKING OFFICE', DEVANAGARI, 56, '#ffffff']]);
  if (rects.food) {
    const r = rects.food;
    g.fillStyle = '#fff4dc';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = '#9c1c1c';
    g.fillRect(r.x, r.y, r.w, 18);
    g.fillRect(r.x, r.y + r.h - 18, r.w, 18);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, station.food.hi, DEVANAGARI, 96, r.x + r.w / 2, r.y + 88, r.w - 60);
    g.fillStyle = '#3b2412';
    fitText(g, station.food.en.toUpperCase(), SANS, 72, r.x + r.w / 2, r.y + 184, r.w - 60);
  }
  for (const [code, r] of Object.entries(rects.cg)) drawLed(g, r, code, 78);
  for (const [pfId, r] of Object.entries(rects.cgTrain)) drawLed(g, r, cg[pfId].train, 62);
  if (rects.brake) {
    const r = rects.brake;
    g.fillStyle = '#f5c518';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = '#111';
    g.lineWidth = 10;
    g.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, 'ब्रेक पावर परीक्षण', DEVANAGARI, 64, r.x + r.w / 2, r.y + 84, r.w - 50);
    fitText(g, 'BRAKE POWER TEST', SANS, 56, r.x + r.w / 2, r.y + 176, r.w - 50);
  }

  if (look) {
    const font = reg ? REGIONAL_FONTS[reg] ?? DEVANAGARI : null;
    const r3 = seededRandom(station.id.length * 977 + 5);
    for (let k = 0; k < 3; k++) drawMural(g, rects[`mural${k}`], culture, k, r3);
    drawFloor(g, rects.floorArt, culture);
    const names3 = [...(reg ? [[short(station.regional), font]] : []), [short(names.hi), DEVANAGARI], [short(names.en).toUpperCase(), SANS]];
    for (const [key, bg, fg] of [['roofName', YELLOW, '#111'], ['bigName', '#16306e', '#ffffff']]) {
      const r = rects[key];
      g.fillStyle = bg;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = fg;
      g.lineWidth = 5;
      g.strokeRect(r.x + 7, r.y + 7, r.w - 14, r.h - 14);
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      names3.forEach(([text, f], i) => fitText(g, text, f, 92, r.x + (r.w * (i + 0.5)) / names3.length, r.y + r.h / 2 + 3, r.w / names3.length - 46));
    }
    const wood = station.signature === 'ramagundam';
    drawExtras(g, rects, { names: [short(names.en), short(names.hi), reg ? short(station.regional) : null, font], reg, platforms: station.layout.platforms });
    for (const [key, text, f] of [['name_ur', URDU[station.signature] ?? short(names.en).toUpperCase(), "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', 'Segoe UI', sans-serif"], ['name_en', short(names.en).toUpperCase(), SANS], ['name_hi', short(names.hi), DEVANAGARI], ['name_rg', short(reg ? station.regional : names.hi), font ?? DEVANAGARI]]) {
      const r = rects[key];
      g.fillStyle = wood ? '#94502f' : '#141f45';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = wood ? '#fff3c9' : '#ffe08a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitText(g, text, f, 96, r.x + r.w / 2, r.y + r.h / 2 + 3, r.w - 40);
    }
    for (const [k, [hi, en, other]] of Object.entries(ROOM_NAMES)) {
      const local = reg && other[reg] && other[reg] !== hi ? [[other[reg], font ?? DEVANAGARI]] : [];
      drawAmenity(g, rects[`rm_${k}`], k, [...local, [hi, DEVANAGARI], [en, SANS]], k === 'aid' ? { bg: '#0f6b3c' } : k === 'police' ? { bg: '#8f1d1d' } : {});
    }
    drawAmenity(g, rects.water, 'water', [['पेयजल', DEVANAGARI], ['DRINKING WATER', SANS]]);
    drawAmenity(g, rects.toilet, 'toilet', [['शौचालय', DEVANAGARI], ['TOILETS', SANS]]);
    drawAmenity(g, rects.stairs, 'stairs', [['पैदल पार पुल', DEVANAGARI], ['FOOT OVER BRIDGE', SANS]]);
    drawAmenity(g, rects.way, 'way', [['निकास', DEVANAGARI], ['WAY OUT', SANS]], { fg: '#ffd21f', right: true });
    drawAmenity(g, rects.wait, 'waiting', [['प्रतीक्षालय', DEVANAGARI], ['WAITING HALL', SANS]]);
    drawAmenity(g, rects.book, 'booking', [['टिकट घर', DEVANAGARI], ['BOOKING OFFICE', SANS]]);
    {
      const r = rects.keep;
      g.fillStyle = '#eec12c';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = '#16130c';
      fitText(g, 'कृपया पीली लाइन के पीछे रहें   ·   STAY BEHIND THE YELLOW LINE', DEVANAGARI, 50, r.x + r.w / 2, r.y + r.h / 2 + 2, r.w - 30);
    }
    for (const pf of station.layout.platforms) {
      const r = rects.pfCol[pf.id];
      const ids = pf.id.split(' ').filter((q) => q && q !== '|');
      g.fillStyle = NAVY;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = YELLOW;
      g.fillRect(r.x, r.y, r.w, 92);
      g.fillStyle = '#111';
      const words = [...(reg && PLATFORM_WORD[reg] ? [[PLATFORM_WORD[reg], font ?? DEVANAGARI]] : []), ['प्लेटफ़ॉर्म', DEVANAGARI], ['PLATFORM', SANS]];
      words.forEach(([w, f], i) => fitText(g, w, f, Math.min(34, 78 / words.length), r.x + r.w / 2, r.y + 8 + (80 * (i + 0.5)) / words.length, r.w - 20));
      g.fillStyle = '#ffffff';
      fitText(g, ids.join(' · '), SANS, 210, r.x + r.w / 2, r.y + 222, r.w - 30);
    }
  }

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  return { texture, rects, size: [c.width, c.height] };
}

/** Points the UVs of a PlaneGeometry/CircleGeometry (0..1) at a rect of the atlas. */
function mapUV(geo, r, [w, h]) {
  const uv = geo.attributes.uv;
  const u0 = r.x / w;
  const u1 = (r.x + r.w) / w;
  const vTop = 1 - r.y / h;
  const vBot = 1 - (r.y + r.h) / h;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), vBot + uv.getY(i) * (vTop - vBot));
  return geo;
}

/**
 * Adds a sign to a ModelBuilder: a w × h quad (or a disc of diameter w when `disc`) at `pos`,
 * turned `rotY` about the vertical (0 = facing +z). `double`: a second face back to back.
 */
export function addSign(b, atlas, key, { w, h = w, pos, rotY = 0, double = true, disc = false, flat = false, gap = 0.02, mat = 'signs' }) {
  if (flat) double = false; // painted on the floor, read from +z (rotY turns it)
  const r = typeof key === 'string' ? atlas.rects[key] : key;
  if (!r) return;
  for (const flip of double ? [0, 1] : [0]) {
    const geo = disc ? new THREE.CircleGeometry(w / 2, 32) : new THREE.PlaneGeometry(w, h);
    if (!flat) mapUV(geo, r, atlas.size);
    if (flat) {
      b.add(mapUV(geo, r, atlas.size).rotateX(-Math.PI / 2), { mat, color: '#ffffff', position: pos, rotation: [0, rotY, 0] });
      return;
    }
    const a = rotY + flip * Math.PI;
    const off = flip ? -gap : gap;
    b.add(geo, { mat, color: '#ffffff', position: [pos[0] + Math.sin(rotY) * off, pos[1], pos[2] + Math.cos(rotY) * off], rotation: [0, a, 0] });
  }
}
