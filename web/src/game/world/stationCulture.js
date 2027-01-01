// The soul of each station: local folk art on the walls, floor patterns, colours, food and flowers, chosen per station
// (or per state for the smaller ones). All pictures are drawn here in code, in the manner of each folk tradition; nothing is
// traced or copied. Which art hangs at which station is the game's choice, not a record of what is painted there.
// Styles after general descriptions (docs/ASSET_CREDITS.md): Warli = white figures on red ochre; Gond = animals filled with
// dots and dashes; Alpona = white floor art; Kolam = lines looped round a grid of dots; Cheriyal = narrative scroll panels.

const TAU = Math.PI * 2;

/** station code/signature or state → theme */
const THEMES = {
  csmt: { art: 'warli', scenes: ['dance', 'local', 'fishing'], floor: 'lotus', ink: '#f6efe2', ground: '#8e3b22', band: ['#8e3b22', '#e9d3a1'], flowers: '#f08a1c' },
  nagpur: { art: 'gond', scenes: ['deer', 'peacock', 'orange'], floor: 'orange', ink: '#1f2a44', ground: '#f3e3bd', band: ['#d9701e', '#3f6b3a'], flowers: '#f59a1b', cart: 'oranges' },
  secunderabad: { art: 'cheriyal', scenes: ['procession', 'charminar', 'weaver'], floor: 'jaali', ink: '#1c1612', ground: '#b3261e', band: ['#3f5fa8', '#e7c04a'], flowers: '#f2a81d', cart: 'bangles' },
  ramagundam: { art: 'cheriyal', scenes: ['miners', 'godavari', 'power'], floor: 'muggu', ink: '#1c1612', ground: '#b3261e', band: ['#c8652a', '#3b4f66'], flowers: '#f2a81d' },
  howrah: { art: 'alpona', scenes: ['fish', 'boats', 'durga'], floor: 'alpona', ink: '#fbf6ea', ground: '#9e2f25', band: ['#9e2f25', '#f2e8d2'], flowers: '#f4b41f', cart: 'flowers' },
  chennai: { art: 'kolam', scenes: ['elephant', 'temple', 'dancer'], floor: 'kolam', ink: '#fdf8ee', ground: '#6f1f2c', band: ['#7c2433', '#e4b23c'], flowers: '#fbf7ec', cart: 'flowers' },
  newdelhi: { art: 'mughal', scenes: ['cypress', 'gate', 'peacock'], floor: 'jaali', ink: '#7a2a22', ground: '#f4ead4', band: ['#a5432f', '#f0e4c8'], flowers: '#f08a1c' },
  Telangana: { art: 'cheriyal', scenes: ['procession', 'godavari', 'weaver'], floor: 'muggu', ink: '#1c1612', ground: '#b3261e', band: ['#3f5fa8', '#e7c04a'], flowers: '#f2a81d' },
  Maharashtra: { art: 'warli', scenes: ['dance', 'farm', 'local'], floor: 'lotus', ink: '#f6efe2', ground: '#8e3b22', band: ['#8e3b22', '#e9d3a1'], flowers: '#f08a1c' },
  'West Bengal': { art: 'alpona', scenes: ['fish', 'boats', 'durga'], floor: 'alpona', ink: '#fbf6ea', ground: '#9e2f25', band: ['#9e2f25', '#f2e8d2'], flowers: '#f4b41f' },
  'Tamil Nadu': { art: 'kolam', scenes: ['elephant', 'temple', 'dancer'], floor: 'kolam', ink: '#fdf8ee', ground: '#6f1f2c', band: ['#7c2433', '#e4b23c'], flowers: '#fbf7ec' },
  'Andhra Pradesh': { art: 'cheriyal', scenes: ['godavari', 'temple', 'procession'], floor: 'muggu', ink: '#2a1a10', ground: '#a8612a', band: ['#8d3a22', '#e7c98a'], flowers: '#f2a81d' },
  'Madhya Pradesh': { art: 'gond', scenes: ['deer', 'peacock', 'tree'], floor: 'lotus', ink: '#1f2a44', ground: '#f3e3bd', band: ['#b5562a', '#3f6b3a'], flowers: '#f59a1b' },
  Chhattisgarh: { art: 'gond', scenes: ['deer', 'tree', 'peacock'], floor: 'lotus', ink: '#1f2a44', ground: '#f3e3bd', band: ['#b5562a', '#3f6b3a'], flowers: '#f59a1b' },
  Bihar: { art: 'madhubani', scenes: ['fish', 'peacock', 'tree'], floor: 'lotus', ink: '#1a1a1a', ground: '#f6ead0', band: ['#b5262a', '#2f7a4a'], flowers: '#f59a1b' },
  Jharkhand: { art: 'madhubani', scenes: ['elephant', 'tree', 'dance'], floor: 'lotus', ink: '#1a1a1a', ground: '#f6ead0', band: ['#b5262a', '#2f7a4a'], flowers: '#f59a1b' },
  Odisha: { art: 'madhubani', scenes: ['boats', 'temple', 'elephant'], floor: 'lotus', ink: '#231410', ground: '#f2d9a4', band: ['#b8331f', '#e5b23a'], flowers: '#f59a1b' },
  Gujarat: { art: 'madhubani', scenes: ['elephant', 'peacock', 'dance'], floor: 'jaali', ink: '#3a1420', ground: '#f4e0b4', band: ['#b0243c', '#1f6f7a'], flowers: '#f59a1b' },
  default: { art: 'mughal', scenes: ['cypress', 'gate', 'peacock'], floor: 'jaali', ink: '#7a2a22', ground: '#f4ead4', band: ['#a5432f', '#f0e4c8'], flowers: '#f08a1c' },
};
const ALIAS = { newdelhiGrand: 'newdelhi', mumbaicentral: 'csmt' };

/** Hand-written routes name no state: the script on the name board tells. */
const BY_SCRIPT = { taml: 'Tamil Nadu', beng: 'West Bengal', telu: 'Telangana', deva: 'Maharashtra', gujr: 'Gujarat', orya: 'Odisha' };

export function cultureFor(station) {
  const sig = ALIAS[station.signature] ?? station.signature;
  return THEMES[sig] ?? THEMES[station.state] ?? THEMES[BY_SCRIPT[station.regionalScript]] ?? THEMES.default;
}

// ---------------------------------------------------------------- drawing (canvas), units: a picture is 1000 × 375
const path = (g, pts, close = true) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
};
const dot = (g, x, y, r) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
const line = (g, x0, y0, x1, y1) => {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
};

/** A shape in the manner of the theme: Warli solid, Gond and Madhubani coloured and filled with dots or hatching, outlined. */
function shape(g, t, draw, col, rand) {
  draw();
  if (t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam') {
    g.fillStyle = t.ink;
    if (t.art === 'warli') g.fill();
    else {
      g.globalAlpha = 0.16;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = t.ink;
      g.lineWidth = 4;
      g.stroke();
    }
    return;
  }
  g.fillStyle = col;
  g.fill();
  g.save();
  g.clip();
  const box = 1100;
  if (t.art === 'gond') {
    g.fillStyle = 'rgba(255,248,225,0.85)';
    for (let y = 4; y < 380; y += 11) for (let x = (y % 22) / 2; x < box; x += 11) dot(g, x, y + Math.sin(x * 0.05) * 5, 2.1);
  } else if (t.art === 'madhubani') {
    g.strokeStyle = 'rgba(20,10,5,0.55)';
    g.lineWidth = 1.4;
    for (let x = -400; x < box; x += 9) line(g, x, 0, x + 375, 375);
  }
  g.restore();
  draw();
  g.strokeStyle = t.art === 'cheriyal' ? '#1c1612' : t.ink;
  g.lineWidth = t.art === 'cheriyal' ? 3 : 3.6;
  g.stroke();
}
const C = { red: '#c8321f', yellow: '#f0b42a', green: '#2f8a4e', blue: '#2c62a8', white: '#f8f1df', skin: '#9a5b34', orange: '#ef7e1d', pink: '#d84f86', black: '#1c1612' };
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

function person(g, t, x, y, h, { arm = 0, sari = false, load = null, tool = null, face = 1 } = {}, rand) {
  const u = h / 10;
  g.lineCap = 'round';
  if (t.art === 'warli') {
    // two triangles meeting at the waist, stick limbs
    g.fillStyle = g.strokeStyle = t.ink;
    g.lineWidth = u * 0.38;
    dot(g, x, y - h + u, u * 0.95);
    path(g, [[x - 1.7 * u, y - 7.7 * u], [x + 1.7 * u, y - 7.7 * u], [x, y - 5.2 * u]]);
    g.fill();
    path(g, [[x, y - 5.4 * u], [x - 1.4 * u, y - 3.4 * u], [x + 1.4 * u, y - 3.4 * u]]);
    g.fill();
    line(g, x - u, y - 3.5 * u, x - 1.5 * u, y);
    line(g, x + u, y - 3.5 * u, x + 1.6 * u - arm * u, y);
    line(g, x - 1.6 * u, y - 7.5 * u, x - 3 * u, y - (5.6 + arm * 2.6) * u);
    line(g, x + 1.6 * u, y - 7.5 * u, x + 3 * u, y - (5.6 - arm * 1.2) * u);
  } else {
    const cloth = pick(rand, [C.red, C.yellow, C.green, C.blue, C.orange, C.pink, C.white]);
    const cloth2 = pick(rand, [C.yellow, C.white, C.orange, C.green]);
    const S = (d, col) => shape(g, t, d, col, rand);
    if (sari) S(() => path(g, [[x - u, y - 5.6 * u], [x + u, y - 5.6 * u], [x + 2.2 * u, y], [x - 2.2 * u, y]]), cloth);
    else for (const s of [-1, 1]) S(() => path(g, [[x + s * 0.1 * u, y - 5.2 * u], [x + s * 1.3 * u, y - 5.2 * u], [x + s * 1.5 * u, y], [x + s * 0.6 * u, y]]), C.white);
    S(() => path(g, [[x - 1.5 * u, y - 7.9 * u], [x + 1.5 * u, y - 7.9 * u], [x + 1.1 * u, y - 5.1 * u], [x - 1.1 * u, y - 5.1 * u]]), sari ? cloth2 : cloth);
    S(() => { g.beginPath(); g.ellipse(x, y - 8.9 * u, u * 0.95, u * 1.15, 0, 0, TAU); }, C.skin);
    g.strokeStyle = t.art === 'alpona' || t.art === 'kolam' ? t.ink : C.skin;
    g.lineWidth = u * 0.5;
    line(g, x - 1.4 * u, y - 7.5 * u, x - 2.6 * u, y - (5.4 + arm * 3) * u);
    line(g, x + 1.4 * u, y - 7.5 * u, x + 2.7 * u, y - (5.4 - arm * 1.2) * u);
    g.fillStyle = C.white; // the big almond eye
    g.beginPath();
    g.ellipse(x + face * 0.35 * u, y - 9 * u, u * 0.42, u * 0.24, 0, 0, TAU);
    g.fill();
    g.fillStyle = C.black;
    dot(g, x + face * 0.4 * u, y - 9 * u, u * 0.16);
    if (!sari) S(() => { g.beginPath(); g.ellipse(x, y - 9.9 * u, u * 1.15, u * 0.5, 0, 0, TAU); }, cloth2);
  }
  g.strokeStyle = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ink : C.black;
  g.fillStyle = t.art === 'warli' ? t.ink : C.yellow;
  g.lineWidth = u * 0.35;
  if (load) shape(g, t, () => { g.beginPath(); g.ellipse(x, y - 10.9 * u, 1.7 * u, 0.9 * u, 0, 0, TAU); }, load, rand);
  if (tool) {
    line(g, x + 2.7 * u, y - 2 * u, x + 3.6 * u, y - 9.6 * u);
    line(g, x + 2.3 * u, y - 9.1 * u, x + 5 * u, y - 9.6 * u);
  }
}
function tree(g, t, x, y, h, rand, fruit = null) {
  const leaf = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ink : C.green;
  g.strokeStyle = t.art === 'cheriyal' || t.art === 'gond' || t.art === 'madhubani' ? '#5a3319' : t.ink;
  g.fillStyle = leaf;
  const grow = (px, py, a, len, w) => {
    const qx = px + Math.cos(a) * len;
    const qy = py - Math.sin(a) * len;
    g.lineWidth = w;
    line(g, px, py, qx, qy);
    if (len < h * 0.09) {
      g.fillStyle = leaf;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.ellipse(qx + Math.cos(i * 1.26 + a) * len * 0.5, qy + Math.sin(i * 1.26 + a) * len * 0.5, len * 0.42, len * 0.17, i * 1.26 + a, 0, TAU);
        g.fill();
      }
      if (fruit && rand() < 0.6) {
        g.fillStyle = fruit;
        dot(g, qx, qy + 6, h * 0.026);
      }
      return;
    }
    for (const s of [-1, 0.1, 1]) grow(qx, qy, a + s * (0.45 + rand() * 0.25), len * (0.62 + rand() * 0.12), w * 0.62);
  };
  grow(x, y, Math.PI / 2 + (rand() - 0.5) * 0.1, h * 0.34, h * 0.05);
}
function beast(g, t, x, y, s, kind, rand, f = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s * f, s);
  const S = (d, c) => shape(g, t, d, c, rand);
  const E = (cx, cy, rx, ry, c, r = 0) => S(() => { g.beginPath(); g.ellipse(cx, cy, rx, ry, r, 0, TAU); }, c);
  if (kind === 'elephant') {
    for (const lx of [-46, -24, 18, 40]) S(() => path(g, [[lx - 11, -50], [lx + 11, -50], [lx + 9, 0], [lx - 9, 0]]), '#4d6a8a');
    E(0, -76, 66, 42, '#4d6a8a');
    E(66, -96, 32, 30, '#4d6a8a');
    S(() => { g.beginPath(); g.moveTo(88, -102); g.quadraticCurveTo(122, -70, 104, -18); g.quadraticCurveTo(98, -6, 92, -18); g.quadraticCurveTo(104, -60, 78, -76); g.closePath(); }, '#4d6a8a');
    E(48, -94, 17, 25, '#7a94ae');
    S(() => path(g, [[-36, -114], [34, -114], [44, -62], [-46, -62]]), C.red); // caparison
    S(() => path(g, [[-22, -150], [22, -150], [30, -116], [-30, -116]]), C.yellow); // howdah
  } else if (kind === 'deer') {
    for (const lx of [-40, -28, 30, 42]) S(() => path(g, [[lx - 4, -52], [lx + 4, -52], [lx + 3, 0], [lx - 3, 0]]), C.orange);
    E(0, -66, 54, 24, C.orange);
    S(() => path(g, [[36, -78], [58, -72], [74, -124], [58, -128]]), C.orange);
    E(74, -130, 21, 11, C.orange, 0.3);
    g.strokeStyle = t.ink;
    g.lineWidth = 5;
    for (const d of [0, 14]) {
      g.beginPath();
      g.moveTo(60 + d, -138);
      g.bezierCurveTo(40 + d, -170, 62 + d * 2, -190, 50 + d * 2.4, -226);
      g.stroke();
      for (const k of [0, 1, 2]) line(g, 52 + d * 1.5, -164 - k * 20, 32 + d * 3.4, -184 - k * 20);
    }
  } else if (kind === 'peacock') {
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (0.5 + 0.055 * i);
      const px = Math.cos(a) * 170 - 10;
      const py = -60 - Math.sin(a) * 120;
      g.strokeStyle = t.art === 'warli' || t.art === 'alpona' ? t.ink : C.green;
      g.lineWidth = 4;
      line(g, -10, -56, px, py);
      E(px, py, 14, 20, C.green, -a);
      E(px, py, 6, 9, C.blue, -a);
    }
    E(6, -56, 38, 24, C.blue, -0.3);
    S(() => { g.beginPath(); g.moveTo(26, -62); g.quadraticCurveTo(52, -90, 44, -130); g.lineTo(58, -132); g.quadraticCurveTo(66, -80, 38, -44); g.closePath(); }, C.blue);
    E(53, -138, 13, 11, C.blue);
    g.strokeStyle = t.ink;
    g.lineWidth = 3;
    for (const k of [-6, 0, 6]) line(g, 52, -148, 52 + k, -166);
    line(g, 0, -34, -4, 0);
    line(g, 14, -34, 14, 0);
  } else if (kind === 'fish') {
    S(() => { g.beginPath(); g.moveTo(-60, 0); g.quadraticCurveTo(0, -46, 62, 0); g.quadraticCurveTo(0, 46, -60, 0); }, pick(rand, [C.orange, C.pink, C.blue]));
    S(() => path(g, [[-52, 0], [-92, -28], [-82, 0], [-92, 28]]), C.yellow);
    g.strokeStyle = t.ink;
    g.lineWidth = 2.4;
    for (let i = -28; i < 40; i += 15) { g.beginPath(); g.arc(i, 0, 16, -1, 1); g.stroke(); }
    g.fillStyle = t.ink;
    dot(g, 45, -5, 4.5);
  } else if (kind === 'bullock') {
    for (const lx of [-38, -24, 26, 40]) S(() => path(g, [[lx - 5, -40], [lx + 5, -40], [lx + 4, 0], [lx - 4, 0]]), C.white);
    E(0, -54, 54, 22, C.white);
    E(34, -76, 14, 12, C.white);
    E(64, -66, 18, 12, C.white, 0.4);
    g.strokeStyle = t.ink;
    g.lineWidth = 4;
    for (const d of [0, 8]) { g.beginPath(); g.moveTo(62 + d, -76); g.quadraticCurveTo(54 + d, -104, 78 + d, -112); g.stroke(); }
  }
  g.restore();
}
/** A train in the picture: an electric engine with its pantograph, and coaches. */
function train(g, t, x, y, s, n, rand) {
  const S = (d, c) => shape(g, t, d, c, rand);
  const ink = t.art === 'cheriyal' || t.art === 'gond' || t.art === 'madhubani' || t.art === 'mughal' ? t.ink : t.ground;
  for (let i = 0; i < n; i++) {
    const x0 = x + i * 106 * s;
    S(() => { g.beginPath(); g.roundRect(x0, y - 52 * s, 98 * s, 40 * s, 5 * s); }, i === 0 ? C.red : C.blue);
    g.fillStyle = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ground : C.white;
    for (let k = 0; k < 5; k++) g.fillRect(x0 + (8 + k * 18) * s, y - 44 * s, 11 * s, 12 * s);
    g.fillStyle = t.art === 'warli' ? t.ink : ink === t.ground ? t.ink : ink;
    for (const k of [14, 30, 68, 84]) dot(g, x0 + k * s, y - 7 * s, 7 * s);
  }
  g.strokeStyle = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ink : C.black;
  g.lineWidth = 3 * s;
  path(g, [[x + 34 * s, y - 52 * s], [x + 52 * s, y - 66 * s], [x + 36 * s, y - 80 * s]], false);
  g.stroke();
  line(g, x - 40, y - 81 * s, x + n * 106 * s + 40, y - 81 * s);
  line(g, x - 40, y, x + n * 106 * s + 40, y);
}
function sun(g, t, x, y, r) {
  g.fillStyle = g.strokeStyle = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ink : C.yellow;
  dot(g, x, y, r * 0.6);
  g.lineWidth = 3;
  for (let i = 0; i < 24; i++) line(g, x + Math.cos((i / 24) * TAU) * r * 0.72, y + Math.sin((i / 24) * TAU) * r * 0.72, x + Math.cos((i / 24) * TAU) * r, y + Math.sin((i / 24) * TAU) * r);
}
function hut(g, t, x, y, s, rand) {
  const S = (d, c) => shape(g, t, d, c, rand);
  S(() => path(g, [[x - 40 * s, y], [x - 40 * s, y - 42 * s], [x + 40 * s, y - 42 * s], [x + 40 * s, y]]), C.orange);
  S(() => path(g, [[x - 56 * s, y - 38 * s], [x, y - 92 * s], [x + 56 * s, y - 38 * s]]), '#a5652c');
  g.fillStyle = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? t.ground : C.black;
  g.fillRect(x - 10 * s, y - 32 * s, 20 * s, 32 * s);
}
function water(g, t, y0, y1) {
  g.strokeStyle = t.art === 'cheriyal' || t.art === 'madhubani' ? '#bfe0ea' : t.ink;
  if (t.art === 'cheriyal' || t.art === 'madhubani') {
    g.fillStyle = '#2f6f9a';
    g.fillRect(0, y0, 1000, y1 - y0);
  }
  g.lineWidth = 3;
  for (let y = y0 + 9; y < y1; y += 17) {
    g.beginPath();
    for (let x = 0; x <= 1000; x += 8) g.lineTo(x, y + Math.sin(x * 0.06 + y) * 4);
    g.stroke();
  }
}
function boat(g, t, x, y, s, rand) {
  const S = (d, c) => shape(g, t, d, c, rand);
  S(() => path(g, [[x, y - 120 * s], [x + 62 * s, y - 34 * s], [x, y - 34 * s]]), C.red);
  S(() => { g.beginPath(); g.moveTo(x - 84 * s, y - 34 * s); g.quadraticCurveTo(x, y + 26 * s, x + 84 * s, y - 34 * s); g.quadraticCurveTo(x, y - 16 * s, x - 84 * s, y - 34 * s); }, '#7a4a22');
  person(g, t, x - 38 * s, y - 16 * s, 62 * s, { arm: 0.6 }, rand);
}
/** Towers, gates and domes: outlines only, as symbols. */
function monument(g, t, x, y, s, kind, rand) {
  const S = (d, c) => shape(g, t, d, c, rand);
  const R = (x0, y0, x1, y1, c) => S(() => path(g, [[x + x0 * s, y + y0 * s], [x + x1 * s, y + y0 * s], [x + x1 * s, y + y1 * s], [x + x0 * s, y + y1 * s]]), c);
  const hole = t.art === 'cheriyal' || t.art === 'mughal' || t.art === 'madhubani' || t.art === 'gond' ? C.black : t.ground;
  if (kind === 'charminar') {
    R(-60, 0, 60, -120, '#ead9a8');
    for (const q of [-60, 60]) {
      R(q - 10, 0, q + 10, -210, '#f0e0b0');
      for (const h of [-120, -165, -205]) R(q - 15, h, q + 15, h - 7, C.yellow);
      S(() => { g.beginPath(); g.arc(x + q * s, y - 212 * s, 12 * s, Math.PI, 0); g.closePath(); }, '#f0e0b0');
    }
    g.fillStyle = hole;
    g.beginPath();
    g.moveTo(x - 32 * s, y);
    g.lineTo(x - 32 * s, y - 52 * s);
    g.quadraticCurveTo(x - 24 * s, y - 84 * s, x, y - 98 * s);
    g.quadraticCurveTo(x + 24 * s, y - 84 * s, x + 32 * s, y - 52 * s);
    g.lineTo(x + 32 * s, y);
    g.fill();
  } else if (kind === 'temple') {
    for (let i = 0; i < 7; i++) {
      const w = 74 - i * 8.5;
      R(-w, -46 - i * 26, w, -72 - i * 26, pick(rand, [C.yellow, C.orange, C.pink, C.green, C.blue]));
      g.fillStyle = t.ink;
      for (let k = -w + 10; k < w - 4; k += 13) dot(g, x + k * s, y + (-58 - i * 26) * s, 3.4 * s);
    }
    R(-80, 0, 80, -46, '#c89a5a');
    g.fillStyle = hole;
    g.fillRect(x - 15 * s, y - 38 * s, 30 * s, 38 * s);
    S(() => { g.beginPath(); g.ellipse(x, y - 238 * s, 26 * s, 12 * s, 0, 0, TAU); }, C.yellow);
  } else if (kind === 'gate') {
    R(-84, 0, -36, -170, '#c8674a');
    R(36, 0, 84, -170, '#c8674a');
    R(-92, -150, 92, -184, '#d98a66');
    R(-60, -184, 60, -206, '#c8674a');
    S(() => { g.beginPath(); g.moveTo(x - 36 * s, y); g.lineTo(x - 36 * s, y - 96 * s); g.arc(x, y - 96 * s, 36 * s, Math.PI, 0); g.lineTo(x + 36 * s, y); }, t.ground);
  } else if (kind === 'power') {
    for (const q of [-120, -60, 0, 60, 120]) {
      R(q - 27, 0, q + 27, -46, '#d9d3c4');
      R(q - 15, -46, q + 15, -60, '#b9b3a4');
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 5; i++) dot(g, x + (q + (rand() - 0.3) * 24 + i * 7) * s, y - (70 + i * 11) * s, (8 + i * 3) * s);
    }
    for (const q of [180, 220, 260]) for (let i = 0; i < 8; i++) R(q, -i * 28, q + 14, -(i + 1) * 28, i % 2 ? C.red : C.white);
  }
}
function border(g, t) {
  const c = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam' ? [t.ink, t.ink] : [C.yellow, C.green];
  g.strokeStyle = c[0];
  g.lineWidth = 5;
  g.strokeRect(9, 9, 982, 357);
  g.lineWidth = 2.5;
  g.strokeRect(33, 33, 934, 309);
  g.fillStyle = c[0];
  const n = 62;
  for (let i = 0; i <= n; i++) {
    const x = 21 + (i * 958) / n;
    for (const y of [21, 354]) {
      if (t.art === 'warli') { path(g, [[x - 6, y + 6], [x + 6, y + 6], [x, y - 6]]); g.fill(); }
      else { g.fillStyle = i % 2 ? c[0] : c[1]; dot(g, x, y, 5.4); }
    }
  }
  for (let i = 1; i < 22; i++) for (const x of [21, 979]) { g.fillStyle = i % 2 ? c[0] : c[1]; dot(g, x, 21 + (i * 333) / 22, 5); }
}
const SCENE = {
  dance(g, t, r) {
    // the spiral dance round the drum player
    for (let i = 0; i < 34; i++) {
      const a = i * 0.43;
      const R = 34 + i * 3.5;
      person(g, t, 330 + Math.cos(a) * R * 1.5, 205 + Math.sin(a) * R + 14, 36 + i * 0.4, { arm: 0.3 }, r);
    }
    hut(g, t, 720, 320, 1.15, r);
    tree(g, t, 870, 322, 210, r);
    sun(g, t, 640, 92, 38);
    for (let i = 0; i < 5; i++) person(g, t, 600 + i * 26, 322, 46, { arm: 0.8, load: C.yellow }, r);
  },
  local(g, t, r) {
    train(g, t, 90, 300, 1.45, 5, r);
    for (let i = 0; i < 15; i++) person(g, t, 90 + i * 58, 158 + (i % 3) * 4, 74, { arm: i % 2 ? 0.7 : 0, load: i % 3 === 0 ? C.orange : null }, r);
    sun(g, t, 900, 92, 30);
  },
  fishing(g, t, r) {
    water(g, t, 262, 338);
    boat(g, t, 250, 262, 1.25, r);
    boat(g, t, 620, 250, 1, r);
    for (let i = 0; i < 6; i++) beast(g, t, 130 + i * 150, 306 - (i % 2) * 10, 0.42, 'fish', r, i % 2 ? 1 : -1);
    sun(g, t, 450, 92, 42);
    tree(g, t, 880, 262, 190, r);
  },
  farm(g, t, r) {
    beast(g, t, 250, 318, 1.1, 'bullock', r);
    beast(g, t, 385, 318, 1.1, 'bullock', r);
    person(g, t, 120, 318, 120, { arm: 0.5 }, r);
    tree(g, t, 560, 320, 240, r);
    hut(g, t, 720, 320, 1.1, r);
    for (let i = 0; i < 4; i++) person(g, t, 815 + i * 42, 320, 92, { arm: 0.2, sari: true, load: C.yellow }, r);
    sun(g, t, 400, 90, 38);
  },
  deer(g, t, r) { tree(g, t, 500, 332, 290, r); beast(g, t, 250, 326, 1.2, 'deer', r); beast(g, t, 750, 326, 1.2, 'deer', r, -1); beast(g, t, 110, 326, 0.7, 'deer', r); beast(g, t, 890, 326, 0.7, 'deer', r, -1); },
  peacock(g, t, r) { tree(g, t, 500, 332, 270, r); beast(g, t, 300, 318, 1.35, 'peacock', r); beast(g, t, 705, 318, 1.35, 'peacock', r, -1); },
  orange(g, t, r) {
    for (const x of [150, 380, 610, 840]) tree(g, t, x, 300, 230, r, C.orange);
    for (let i = 0; i < 4; i++) {
      person(g, t, 262 + i * 190, 330, 130, { sari: i % 2 === 0, arm: 0.7, load: C.orange }, r);
      g.fillStyle = C.orange;
      for (let k = 0; k < 9; k++) dot(g, 300 + i * 190 + (k % 4) * 15, 326 - Math.floor(k / 4) * 12, 8);
    }
  },
  tree(g, t, r) { for (const x of [200, 500, 800]) tree(g, t, x, 332, 280, r); for (const x of [350, 650]) beast(g, t, x, 326, 0.8, 'deer', r, x < 500 ? 1 : -1); },
  procession(g, t, r) { beast(g, t, 250, 326, 1.35, 'elephant', r); for (let i = 0; i < 9; i++) person(g, t, 450 + i * 56, 328, 150, { arm: i % 2 ? 0.8 : 0.2, sari: i % 3 === 1, load: i % 3 === 1 ? C.yellow : null, face: -1 }, r); person(g, t, 92, 328, 150, { arm: 0.6 }, r); },
  charminar(g, t, r) { monument(g, t, 500, 326, 1.25, 'charminar', r); for (const i of [0, 1, 2, 3]) { person(g, t, 90 + i * 76, 328, 150, { sari: i % 2 === 0, arm: 0.4 }, r); person(g, t, 660 + i * 84, 328, 150, { sari: i % 2 === 1, arm: 0.5, face: -1, load: i % 2 ? C.orange : null }, r); } },
  weaver(g, t, r) {
    for (const x0 of [90, 540]) {
      const S = (d, c) => shape(g, t, d, c, r);
      S(() => path(g, [[x0, 130], [x0 + 230, 130], [x0 + 230, 320], [x0, 320]]), '#7a4a22');
      for (let i = 0; i < 11; i++) { g.fillStyle = [C.red, C.yellow, C.blue, C.white][i % 4]; g.fillRect(x0 + 14, 144 + i * 15, 202, 12); }
      person(g, t, x0 + 310, 328, 160, { arm: 0.5, sari: x0 > 300, face: -1 }, r);
    }
  },
  miners(g, t, r) {
    g.fillStyle = '#2a2422';
    path(g, [[60, 335], [60, 250], [330, 110], [560, 190], [700, 335]]);
    g.fill();
    for (let i = 0; i < 70; i++) { g.fillStyle = i % 3 ? '#413a37' : '#5b524d'; dot(g, 100 + r() * 520, 320 - r() * 120 * Math.min(1, r() + 0.3), 5 + r() * 6); }
    for (let i = 0; i < 5; i++) person(g, t, 150 + i * 118, 332, 168, { arm: 0.9, tool: true, load: null }, r);
    for (let i = 0; i < 3; i++) person(g, t, 770 + i * 72, 332, 160, { sari: true, arm: 0.8, load: '#2a2422', face: -1 }, r);
  },
  power(g, t, r) { monument(g, t, 300, 250, 0.95, 'power', r); train(g, t, 130, 322, 1.05, 6, r); for (let i = 0; i < 2; i++) person(g, t, 840 + i * 70, 326, 150, { arm: 0.7, face: -1 }, r); sun(g, t, 690, 90, 34); },
  godavari(g, t, r) { water(g, t, 258, 340); g.strokeStyle = C.yellow; g.lineWidth = 7; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(100 + i * 134, 232, 66, Math.PI, 0); g.stroke(); line(g, 34 + i * 134, 232, 34 + i * 134, 300); } train(g, t, 250, 158, 1, 5, r); boat(g, t, 170, 322, 0.75, r); boat(g, t, 760, 326, 0.75, r); },
  fish(g, t, r) { water(g, t, 50, 325); for (let i = 0; i < 8; i++) beast(g, t, 140 + (i % 4) * 240, 120 + Math.floor(i / 4) * 130, 1.05, 'fish', r, i < 4 ? 1 : -1); lotus(g, t, 500, 190, 62); },
  boats(g, t, r) { water(g, t, 268, 340); boat(g, t, 200, 272, 1.25, r); boat(g, t, 510, 262, 1.5, r); boat(g, t, 810, 274, 1.15, r); sun(g, t, 350, 88, 36); },
  durga(g, t, r) {
    for (let i = 0; i < 9; i++) { g.strokeStyle = t.ink; g.lineWidth = 3; g.beginPath(); g.arc(500, 210, 92 + i * 9, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
    for (const x of [140, 860]) lotus(g, t, x, 190, 96);
    for (const [x, h] of [[330, 170], [670, 170]]) person(g, t, x, 330, h, { sari: true, arm: 0.9 }, r);
    lotus(g, t, 500, 210, 78);
    for (const x of [235, 765]) beast(g, t, x, 300, 0.5, 'fish', r);
  },
  elephant(g, t, r) { beast(g, t, 260, 326, 1.5, 'elephant', r); beast(g, t, 740, 326, 1.5, 'elephant', r, -1); lotus(g, t, 500, 200, 84); },
  temple(g, t, r) { monument(g, t, 500, 330, 1.15, 'temple', r); tree(g, t, 850, 330, 230, r); tree(g, t, 150, 330, 230, r); for (const x of [290, 340, 660, 710]) person(g, t, x, 330, 130, { sari: x % 20 === 0, arm: 0.5 }, r); },
  dancer(g, t, r) { for (let i = 0; i < 5; i++) { person(g, t, 150 + i * 175, 330, 230, { sari: true, arm: i % 2 ? 1 : 0.3 }, r); if (i < 4) lotus(g, t, 238 + i * 175, 110, 36); } },
  cypress(g, t, r) {
    for (let i = 0; i < 7; i++) {
      const x = 100 + i * 133;
      shape(g, t, () => { g.beginPath(); g.moveTo(x - 54, 332); g.lineTo(x - 54, 140); g.quadraticCurveTo(x - 46, 84, x, 58); g.quadraticCurveTo(x + 46, 84, x + 54, 140); g.lineTo(x + 54, 332); g.closePath(); }, i % 2 ? '#e7d3a6' : '#eadfc4', r);
      if (i % 2) shape(g, t, () => { g.beginPath(); g.moveTo(x, 92); g.quadraticCurveTo(x + 40, 210, x, 300); g.quadraticCurveTo(x - 40, 210, x, 92); }, '#35684a', r);
      else {
        for (const [dx, dy, s] of [[0, 130, 23], [-20, 180, 17], [20, 180, 17], [0, 212, 19]]) { g.strokeStyle = '#35684a'; g.lineWidth = 4; line(g, x, 300, x + dx, dy); lotus(g, { ...t, art: 'madhubani' }, x + dx, dy, s, C.red); }
        shape(g, t, () => path(g, [[x - 20, 290], [x + 20, 290], [x + 13, 324], [x - 13, 324]]), C.blue, r);
      }
    }
  },
  gate(g, t, r) { monument(g, t, 500, 330, 1.3, 'gate', r); for (const x of [150, 300, 700, 850]) tree(g, t, x, 330, 210, r); for (let i = 0; i < 3; i++) { person(g, t, 205 + i * 30, 332, 96, { arm: 0.3 }, r); person(g, t, 745 + i * 34, 332, 96, { arm: 0.3, sari: true }, r); } },
};
function lotus(g, t, x, y, R, col = C.pink) {
  const plain = t.art === 'warli' || t.art === 'alpona' || t.art === 'kolam';
  for (const [n, r0, w] of [[12, 1, 0.2], [8, 0.66, 0.2]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (n === 8 ? 0.2 : 0);
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(R * r0 * 0.6, -R * w, R * r0, 0);
      g.quadraticCurveTo(R * r0 * 0.6, R * w, 0, 0);
      g.fillStyle = col;
      if (!plain) g.fill();
      g.strokeStyle = plain ? t.ink : t.ink;
      g.lineWidth = Math.max(2, R * 0.045);
      g.stroke();
      g.restore();
    }
  }
  g.fillStyle = plain ? t.ink : C.yellow;
  dot(g, x, y, R * 0.16);
}

/** One wall picture (k = 0…2) into the rect r of a canvas. */
export function drawMural(g, r, theme, k, rand) {
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.translate(r.x, r.y);
  g.scale(r.w / 1000, r.h / 375);
  g.fillStyle = theme.ground;
  g.fillRect(0, 0, 1000, 375);
  for (let i = 0; i < 260; i++) { // brushed ground
    g.fillStyle = `rgba(${i % 2 ? '255,240,210' : '40,15,5'},${0.02 + rand() * 0.04})`;
    g.fillRect(rand() * 1000, rand() * 375, 20 + rand() * 90, 2 + rand() * 5);
  }
  SCENE[theme.scenes[k % theme.scenes.length]](g, theme, rand);
  border(g, theme);
  g.restore();
}

/** The floor medallion at the entrance, drawn round a centre in a square rect (transparent is not used: stone behind). */
export function drawFloor(g, r, theme) {
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.translate(r.x + r.w / 2, r.y + r.h / 2);
  g.scale(r.w / 512, r.h / 512);
  const [A, B] = theme.band;
  g.fillStyle = '#b9ae99';
  g.fillRect(-256, -256, 512, 512);
  const ring = (R, c) => { g.fillStyle = c; dot(g, 0, 0, R); };
  const petals = (n, r0, r1, w, c, edge) => {
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i / n) * TAU);
      g.beginPath();
      g.moveTo(r0, 0);
      g.quadraticCurveTo((r0 + r1) / 2, -w, r1, 0);
      g.quadraticCurveTo((r0 + r1) / 2, w, r0, 0);
      if (c) { g.fillStyle = c; g.fill(); }
      if (edge) { g.strokeStyle = edge; g.lineWidth = 4; g.stroke(); }
      g.restore();
    }
  };
  ring(250, A);
  ring(238, '#e9e0cb');
  if (theme.floor === 'kolam' || theme.floor === 'muggu') {
    ring(232, '#5b2a26');
    g.fillStyle = g.strokeStyle = '#fbf6ea';
    g.lineWidth = 5;
    const d = 46;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      if (Math.abs(i) + Math.abs(j) > 4) continue;
      dot(g, i * d, j * d, 5);
      if ((i + j) % 2 === 0) { // loops round the dots
        g.beginPath();
        for (let k = 0; k <= 40; k++) { const a = (k / 40) * TAU; const R = d * (0.72 + 0.26 * Math.cos(4 * a)); g.lineTo(i * d + Math.cos(a) * R, j * d + Math.sin(a) * R); }
        g.stroke();
      }
    }
    if (theme.floor === 'muggu') petals(8, 0, 40, 16, B, null);
  } else if (theme.floor === 'alpona') {
    ring(232, '#8f2c22');
    petals(16, 150, 226, 24, null, '#fbf6ea');
    petals(12, 70, 148, 26, null, '#fbf6ea');
    petals(8, 8, 72, 18, '#fbf6ea', null);
    g.fillStyle = '#fbf6ea';
    for (let i = 0; i < 48; i++) dot(g, Math.cos((i / 48) * TAU) * 152, Math.sin((i / 48) * TAU) * 152, 3.6);
  } else if (theme.floor === 'orange') {
    petals(16, 120, 232, 27, '#3f7a3c', '#264b25');
    ring(128, '#e4771a');
    ring(114, '#f6b25a');
    for (let i = 0; i < 10; i++) { g.save(); g.rotate((i / 10) * TAU); g.fillStyle = '#ee8d22'; g.beginPath(); g.moveTo(14, 0); g.lineTo(104, -28); g.quadraticCurveTo(116, 0, 104, 28); g.closePath(); g.fill(); g.restore(); }
  } else if (theme.floor === 'jaali') {
    for (const [n, R, c] of [[12, 232, A], [12, 190, '#e9e0cb'], [6, 176, B], [6, 132, '#e9e0cb'], [12, 116, A], [12, 70, B]]) {
      path(g, Array.from({ length: n * 2 }, (_, i) => { const q = i % 2 ? R * 0.74 : R; return [Math.cos((i / (n * 2)) * TAU) * q, Math.sin((i / (n * 2)) * TAU) * q]; }));
      g.fillStyle = c;
      g.fill();
    }
  } else {
    petals(16, 90, 232, 27, A, B);
    petals(12, 40, 150, 24, B, A);
    ring(44, A);
  }
  g.restore();
}
