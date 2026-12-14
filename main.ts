// "Loaf Achieved!" — a tiny kitchen robot, flour-dusted, hoisting a
// hilariously lopsided sourdough overhead JUST as it starts to slide.
// One frozen moment: proud robot, doomed loaf, flour bursting mid-air.
// Every pixel is computed here from shapes, gradients and seeded dust —
// no image assets, no network. Writes one 1024x1024 PNG.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---- tunable knobs (candidate variants tweak these) ----
const TILT = -0.19;        // loaf lean, radians (negative = left end up)
const DROOP = 78;          // how far the right end of the loaf sags, px
const PUFF = 1.0;          // flour-burst size multiplier
const STEAM = 1.0;         // steam wisp strength
const EYE_GLOW = 1.0;      // amber eye glow strength

const S = 1024, SS = 2, BS = S * SS;
const px = new Float32Array(BS * BS * 3);

type C = [number, number, number];
const rgb = (h: string): C => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const lerp = (a: C, b: C, t: number): C => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

let s = 14072026;
const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

function dab(x: number, y: number, c: C, a: number) {
  if (x < 0 || y < 0 || x >= BS || y >= BS || a <= 0) return;
  const i = (y * BS + x) * 3, k = Math.min(1, a);
  px[i] = px[i] * (1 - k) + c[0] * k;
  px[i + 1] = px[i + 1] * (1 - k) + c[1] * k;
  px[i + 2] = px[i + 2] * (1 - k) + c[2] * k;
}

// rotate a point around a pivot
const rot = (x: number, y: number, cx: number, cy: number, a: number): [number, number] => {
  const dx = x - cx, dy = y - cy, co = Math.cos(a), si = Math.sin(a);
  return [cx + dx * co - dy * si, cy + dx * si + dy * co];
};

// scanline-fill a polygon; colour may be a function of vertical fraction t
function fill(pts: [number, number][], col: C | ((t: number) => C), alpha = 1) {
  const P = pts.map(([x, y]) => [x * SS, y * SS] as [number, number]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const xa = Math.max(0, Math.floor(x0)), xb = Math.min(BS - 1, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0)), yb = Math.min(BS - 1, Math.ceil(y1));
  for (let y = ya; y <= yb; y++) {
    const xs: number[] = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
    }
    xs.sort((a, b) => a - b);
    const t = (y - y0) / Math.max(1, y1 - y0);
    const c = typeof col === "function" ? col(t) : col;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(xa, Math.ceil(xs[k])), to = Math.min(xb, Math.floor(xs[k + 1]));
      for (let x = from; x <= to; x++) dab(x, y, c, alpha);
    }
  }
}

function oval(cx: number, cy: number, rx: number, ry: number, tilt = 0, n = 64): [number, number][] {
  const out: [number, number][] = [], co = Math.cos(tilt), si = Math.sin(tilt);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
    out.push([cx + ex * co - ey * si, cy + ex * si + ey * co]);
  }
  return out;
}

// smooth closed blob through anchor points (Catmull-Rom -> cubic bezier)
function blob(pts: [number, number][], tight = 0.22): [number, number][] {
  const out: [number, number][] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) * tight, p1[1] + (p2[1] - p0[1]) * tight];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) * tight, p2[1] - (p3[1] - p1[1]) * tight];
    for (let k = 0; k < 14; k++) {
      const t = k / 14, u = 1 - t;
      out.push([
        u ** 3 * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p2[0],
        u ** 3 * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p2[1],
      ]);
    }
  }
  return out;
}

// thick line with round caps: stamp discs along the path
function line(pts: [number, number][], w: number, col: C, alpha = 1) {
  const r = (w / 2) * SS;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) * SS / 2));
    for (let k = 0; k <= steps; k++) {
      const cx = (ax + (bx - ax) * (k / steps)) * SS, cy = (ay + (by - ay) * (k / steps)) * SS;
      for (let y = Math.floor(cy - r); y <= cy + r; y++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) dab(x, y, col, alpha);
    }
  }
}
const arcPts = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 48): [number, number][] => {
  const p: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  return p;
};
const vgrad = (top: string, bot: string) => (t: number) => lerp(rgb(top), rgb(bot), t);

// ============ background: dark cosy kitchen, oven glow right ============
for (let y = 0; y < BS; y++) for (let x = 0; x < BS; x++) {
  const gx = x / SS - 830, gy = y / SS - 260;
  const glow = Math.max(0, 1 - Math.hypot(gx, gy) / 700);
  const base = lerp(rgb("#241610"), rgb("#120b07"), y / BS);
  const c = lerp(base, rgb("#b4651f"), glow * glow * 0.55);
  const i = (y * BS + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
// warm bokeh, oven glow
for (let i = 0; i < 34; i++) {
  const cx = 640 + rnd() * 384, cy = rnd() * 560, r = 12 + rnd() * 52;
  fill(oval(cx, cy, r, r), rgb(i % 3 ? "#ffb35c" : "#ff8f3d"), 0.08 + rnd() * 0.12);
}
for (let i = 0; i < 12; i++) { // faint cool bokeh, left
  const cx = rnd() * 260, cy = rnd() * 500, r = 10 + rnd() * 30;
  fill(oval(cx, cy, r, r), rgb("#7fa8a0"), 0.05 + rnd() * 0.06);
}
// wooden shelf plank, low, blurred by darkness
fill([[0, 936], [1024, 936], [1024, 1024], [0, 1024]], vgrad("#3a2417", "#1c110a"));
line([[0, 936], [1024, 936]], 4, rgb("#5a3a22"), 0.8);
// soft ground shadow under the robot
fill(oval(512, 968, 300, 46), rgb("#000000"), 0.45);

// ============ the loaf (top third, tilted, right end sagging) ============
// loaf outline in local coords, rotated around its centre
const LX = 512, LY = 218;
const loafPts: [number, number][] = [
  [LX - 268, LY - 52], [LX - 120, LY - 108], [LX + 60, LY - 100], [LX + 210, LY - 66],
  [LX + 288, LY + 2], [LX + 296, LY + DROOP - 18], [LX + 238, LY + DROOP + 30],
  [LX + 60, LY + 88], [LX - 140, LY + 76], [LX - 252, LY + 34], [LX - 292, LY - 8],
].map(([x, y]) => rot(x, y, LX, LY, TILT));
fill(blob(loafPts), vgrad("#e0aa5e", "#8a5424"));
// darker toasted bottom edge (thin, so the hands can meet the loaf)
fill(blob(loafPts.map(([x, y]) => [x, y + 26])), rgb("#6e3f1a"), 0.18);
// pale flour-dusted crown
const crown: [number, number][] = [
  [LX - 180, LY - 44], [LX - 90, LY - 78], [LX + 30, LY - 72], [LX + 150, LY - 48],
  [LX + 190, LY - 12], [LX + 90, LY - 26], [LX - 30, LY - 34], [LX - 150, LY - 14],
].map(([x, y]) => rot(x, y, LX, LY, TILT));
fill(blob(crown), rgb("#f6ead2"), 0.55);
// a second small flour patch on the drooping end
const patch: [number, number][] = [
  [LX + 210, LY - 20], [LX + 260, LY - 6], [LX + 268, LY + 26], [LX + 220, LY + 30], [LX + 196, LY + 4],
].map(([x, y]) => rot(x, y, LX, LY, TILT));
fill(blob(patch), rgb("#f6ead2"), 0.5);
// scored ear: three slashes along the crown
for (const [sx, sy, len] of [[-140, -52, 92], [-20, -62, 104], [100, -52, 96]] as [number, number, number][]) {
  const [ax, ay] = rot(LX + sx, LY + sy, LX, LY, TILT);
  const [bx, by] = rot(LX + sx + len * 0.7, LY + sy + len * 0.55, LX, LY, TILT);
  line([[ax, ay], [bx, by]], 13, rgb("#7a441c"), 0.9);
  line([[ax, ay - 5], [bx, by - 5]], 5, rgb("#f2d9a8"), 0.9);
}
// crust sheen: warm highlight hugging the loaf's upper-left edge
fill(oval(LX - 150, LY - 62, 150, 26, -0.14), rgb("#ffd98f"), 0.4);
// crumbs breaking off the drooping end
for (let i = 0; i < 14; i++) {
  const cx = LX + 250 + rnd() * 90, cy = LY + DROOP + 30 + rnd() * 150;
  fill(oval(cx, cy, 4 + rnd() * 9, 3 + rnd() * 7, rnd() * 3), rgb(rnd() < 0.5 ? "#a06a32" : "#d9a05e"), 0.95);
}
// flour burst off the left end of the loaf (the moment!)
for (let i = 0; i < 70; i++) {
  const a = rnd() * Math.PI * 2, d = (6 + rnd() ** 1.6 * 150) * PUFF;
  const cx = LX - 268 + Math.cos(a) * d * 1.3, cy = LY - 20 + Math.sin(a) * d * 0.8 - rnd() * 20;
  const r = (3 + rnd() * 13) * PUFF;
  fill(oval(cx, cy, r, r * 0.8), rgb("#fffaf0"), 0.25 + rnd() * 0.6);
}
// steam wisps off the warm crust
for (const [sx, amp, ph] of [[-60, 26, 0], [30, 32, 1.4], [120, 22, 2.6]] as [number, number, number][]) {
  const pts: [number, number][] = [];
  for (let k = 0; k <= 20; k++) {
    const t = k / 20, y = LY - 90 - t * 88 * STEAM;
    pts.push([LX + sx + Math.sin(t * 5 + ph) * amp * t, y]);
  }
  line(pts, 8, rgb("#fff6e0"), 0.17 * STEAM);
}

// ============ robot arms, reaching up to the loaf ============
// left arm (viewer left): shoulder -> elbow -> hand under loaf's left end
line([[392, 742], [330, 560], [306, 336]], 64, rgb("#2e7f7a"));
line([[392, 742], [330, 560], [306, 336]], 48, rgb("#f2e6cf"));
line([[392, 742], [330, 560]], 48, rgb("#e0cfa8"), 0.5);
// right arm: shoulder -> elbow -> hand under the sagging end
line([[632, 742], [700, 570], [742, 336]], 64, rgb("#2e7f7a"));
line([[632, 742], [700, 570], [742, 336]], 48, rgb("#f2e6cf"));
line([[632, 742], [700, 570]], 48, rgb("#e0cfa8"), 0.5);
// claw hands gripping the loaf's underside
for (const [hx, hy, tilt] of [[300, 330, -0.5], [746, 330, 0.5]] as [number, number, number][]) {
  fill(oval(hx, hy, 46, 40, tilt), rgb("#e8d9b8"));
  for (let f = -1; f <= 1; f++)
    fill(oval(hx + f * 30, hy - 34 - Math.abs(f) * -6, 13, 20, tilt), rgb("#f2e6cf"));
}
// flour smears on the forearms
for (let i = 0; i < 26; i++) {
  const onLeft = rnd() < 0.5;
  const t = rnd();
  const x = onLeft ? 392 + (306 - 392) * t : 632 + (742 - 632) * t;
  const y = onLeft ? 742 + (336 - 742) * t : 742 + (336 - 742) * t;
  fill(oval(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40, 4 + rnd() * 10, 3 + rnd() * 7), rgb("#fffaf0"), 0.5 + rnd() * 0.4);
}

// ============ robot body + apron ============
fill(blob([[512, 700], [664, 720], [700, 860], [668, 1000], [356, 1000], [324, 860], [360, 720]]),
  vgrad("#f2e6cf", "#d9c49a"));
fill(blob([[512, 716], [640, 740], [664, 850], [640, 1000], [384, 1000], [360, 850], [384, 740]]),
  vgrad("#3fa7a0", "#2b7f7a")); // apron
// apron pocket + strap
fill(blob([[452, 830], [572, 830], [560, 930], [464, 930]]), rgb("#2b7f7a"), 0.9);
line([[452, 830], [572, 830]], 6, rgb("#f2e6cf"), 0.8);
line([[400, 726], [440, 800]], 14, rgb("#2b7f7a"));
line([[624, 726], [584, 800]], 14, rgb("#2b7f7a"));
// flour dust all over the apron
for (let i = 0; i < 90; i++) {
  const x = 400 + rnd() * 224, y = 730 + rnd() * 260;
  fill(oval(x, y, 3 + rnd() * 11, 2 + rnd() * 8), rgb("#fffaf0"), 0.35 + rnd() * 0.5);
}
// chest badge: a tiny loaf
fill(oval(512, 782, 34, 20, -0.2), rgb("#d9a05e"));
fill(oval(512, 776, 30, 12, -0.2), rgb("#f6ead2"), 0.8);

// ============ robot head (the face is the centre of the frame) ============
fill(blob([[512, 400], [676, 420], [716, 540], [688, 676], [512, 716], [336, 676], [308, 540], [348, 420]]),
  vgrad("#f7ecd4", "#e2cda3"));
// teal side panels / ears
for (const sx of [-1, 1]) {
  fill(blob([[512 + sx * 176, 470], [512 + sx * 216, 500], [512 + sx * 210, 610], [512 + sx * 172, 630]]),
    rgb("#3fa7a0"));
  fill(oval(512 + sx * 196, 556, 16, 26), rgb("#2b7f7a"));
}
// antenna, bent sideways so it stays clear of the loaf and the hand, flour-dusted, glowing tip
line([[432, 418], [384, 402], [340, 398]], 12, rgb("#c9b48a"));
fill(oval(330, 398, 19, 19), rgb("#ffb35c"));
fill(oval(330, 398, 29, 29), rgb("#ffb35c"), 0.25 * EYE_GLOW);
fill(oval(384, 402, 15, 11, -0.6), rgb("#fffaf0"), 0.9); // flour on the antenna
fill(oval(414, 410, 11, 8, -0.6), rgb("#fffaf0"), 0.8);

// flour smudges on the face
fill(oval(400, 470, 46, 26, 0.3), rgb("#fffaf0"), 0.75);
fill(oval(628, 636, 40, 22, -0.3), rgb("#fffaf0"), 0.7);
fill(oval(560, 420, 30, 16, 0.2), rgb("#fffaf0"), 0.55);
for (let i = 0; i < 40; i++) { // speckles
  const x = 380 + rnd() * 264, y = 430 + rnd() * 240;
  fill(oval(x, y, 2 + rnd() * 5, 2 + rnd() * 4), rgb("#fffaf0"), 0.4 + rnd() * 0.4);
}

// ---- eyes: left squints with pride (glowing amber), right wide ----
const exL = 448, exR = 584, ey = 540;
// glow halo behind the squinting eye
fill(oval(exL, ey, 66, 46), rgb("#ffb35c"), 0.30 * EYE_GLOW);
fill(oval(exL, ey, 52, 34), rgb("#ffcf7a"), 0.45 * EYE_GLOW);
// squinting eye: a happy closed arc, glowing
fill(oval(exL, ey, 46, 30), rgb("#3a2417"));
fill(oval(exL, ey + 4, 40, 24), rgb("#ff9f2e"));
line(arcPts(exL, ey + 2, 40, 26, Math.PI * 1.12, Math.PI * 1.88), 10, rgb("#3a2417"));
fill(oval(exL - 14, ey - 6, 12, 7, -0.4), rgb("#fff3d6"), 0.95); // glint
// wide eye: round, bright, looking up at the loaf
fill(oval(exR, ey, 50, 56), rgb("#3a2417"));
fill(oval(exR, ey + 12, 38, 40), rgb("#5a3822"), 0.85);
fill(oval(exR, ey + 22, 24, 26), rgb("#2a180e"));
fill(oval(exR + 16, ey - 24, 15, 18), rgb("#ffffff")); // key highlight
fill(oval(exR - 18, ey + 22, 8, 10), rgb("#ffe9c4"), 0.95);
line(arcPts(exR, ey - 4, 52, 58, Math.PI * 1.08, Math.PI * 1.92), 11, rgb("#8a5a30"));
// proud raised brow over the squint
line(arcPts(exL, ey - 62, 52, 26, Math.PI * 1.15, Math.PI * 1.85), 9, rgb("#8a5a30"));
// nose + proud little smile
fill(oval(512, 620, 16, 12), rgb("#c97e3f"));
line(arcPts(512, 632, 44, 30, Math.PI * 0.15, Math.PI * 0.85), 9, rgb("#8a5a30"));
// blush, flour-kissed
fill(oval(392, 600, 34, 18, 0.25), rgb("#f4a6a0"), 0.5);
fill(oval(632, 600, 34, 18, -0.25), rgb("#f4a6a0"), 0.5);

// ============ floating flour motes catching the light ============
for (let i = 0; i < 60; i++) {
  const x = 120 + rnd() * 784, y = 120 + rnd() * 700;
  fill(oval(x, y, 2 + rnd() * 6, 2 + rnd() * 5), rgb("#fffaf0"), 0.3 + rnd() * 0.55);
}
// sparkle glints on the crust and the eye
const star = (cx: number, cy: number, r: number, col: string, a = 0.9) => {
  fill([[cx, cy - r], [cx + r * 0.22, cy - r * 0.22], [cx + r, cy], [cx + r * 0.22, cy + r * 0.22],
        [cx, cy + r], [cx - r * 0.22, cy + r * 0.22], [cx - r, cy], [cx - r * 0.22, cy - r * 0.22]], rgb(col), a);
};
star(700, 150, 22, "#fff3d6");
star(180, 420, 16, "#ffe9c4");
star(880, 560, 18, "#fff3d6");

// ============ downsample + hand-encoded PNG ============
const raw = Buffer.alloc(S * (1 + S * 3));
for (let y = 0; y < S; y++) {
  raw[y * (1 + S * 3)] = 0;
  for (let x = 0; x < S; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++)
        sum += px[((y * SS + dy) * BS + x * SS + dx) * 3 + ch];
      raw[y * (1 + S * 3) + 1 + x * 3 + ch] = Math.round(sum / (SS * SS));
    }
  }
}
const table = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c; }
const crc = (b: Buffer) => {
  let c = 0xffffffff;
  for (const byte of b) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crcB = Buffer.alloc(4); crcB.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, crcB]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${S}x${S}, ${png.length} bytes)`);
