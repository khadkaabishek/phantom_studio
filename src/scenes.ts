import { drawSprite, spriteSize } from "./sprites";

// Procedural paranormal scenes. Everything is drawn with Canvas paths and gradients.
// Scenes are drawn BEHIND the person (the pipeline composites the person on top).

export interface Person { cx: number; minX: number; maxX: number; minY: number; maxY: number } // normalized 0..1
export interface SceneCtx { g: CanvasRenderingContext2D; w: number; h: number; p: number; t: number; person: Person; doorX: number }
export interface Scene {
  id: string; name: string; duration: number;
  darkness: (p: number) => number;
  glitchAt?: number[];
  draw: (c: SceneCtx) => void;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (p: number, a: number, b: number, r = 0.04) => ss(a, a + r, p) - ss(b - r, b, p);

// ---------- primitives ----------
function glowEyes(g: CanvasRenderingContext2D, x: number, y: number, spacing: number, rx: number, ry: number, a: number, blink: number) {
  g.save(); g.globalCompositeOperation = "lighter";
  for (const s of [-1, 1]) {
    const cx = x + (s * spacing) / 2;
    const gl = g.createRadialGradient(cx, y, 0, cx, y, rx * 3.4);
    gl.addColorStop(0, `rgba(255,90,60,${0.5 * a * blink})`); gl.addColorStop(1, "rgba(120,0,0,0)");
    g.fillStyle = gl; g.beginPath(); g.arc(cx, y, rx * 3.4, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(cx, y); g.scale(1, Math.max(0.04, blink) * (ry / rx));
    const co = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    co.addColorStop(0, `rgba(255,248,225,${a})`); co.addColorStop(0.5, `rgba(255,120,80,${a * 0.9})`); co.addColorStop(1, "rgba(255,40,30,0)");
    g.fillStyle = co; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.restore();
}

function eyePocket(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(0,0,0,${0.85 * a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

const shoulderY = (c: SceneCtx) => (c.person.minY + 0.3 * (c.person.maxY - c.person.minY)) * c.h;

// ---------- the ten scenes (sprites cut from the reference images) ----------
export const SCENES: Scene[] = [
  {
    id: "walker", name: "Tall figure walks behind you and stops to stare", duration: 18000,
    darkness: (p) => 0.1 * ss(0, 0.2, p) * (1 - ss(0.85, 1, p)),
    glitchAt: [0.5, 0.88],
    draw: ({ g, w, h, p, t }) => {
      const walk = 1 - ss(0.42, 0.5, p);
      const x = lerp(-0.1, 0.78, ss(0, 0.5, p) * 0.7 + clamp(p / 0.5) * 0.3) * w;
      const step = Math.sin(t * 0.0042);
      const alpha = 0.95 * ss(0, 0.06, p) * (1 - ss(0.85, 1, p));
      const grow = 1 + 0.05 * ss(0.5, 0.7, p);
      drawSprite(g, "tall", x, h * 0.95 - Math.abs(step) * h * 0.008 * walk, {
        alpha, height: h * 0.8 * grow, rot: step * 0.035 * walk, soft: 0.45 * (1 - ss(0.5, 0.7, p)),
        shade: lerp(0.8, 0.05, ss(0.52, 0.72, p)),
      });
    },
  },
  {
    id: "shoulder", name: "Face peeks over your shoulder", duration: 12000,
    darkness: (p) => 0.08 * bump(p, 0.1, 0.85),
    glitchAt: [0.78],
    draw: (c) => {
      const { g, w, h, p, t, person } = c;
      const peek = ss(0.2, 0.45, p) - ss(0.62, 0.8, p);
      const alpha = 0.97 * ss(0.1, 0.35, p) * (1 - ss(0.7, 0.85, p));
      const hh = h * 0.27, sz = spriteSize("ghost_head", hh);
      const edge = person.maxX * w;
      const x = lerp(edge - sz.w * 0.35, edge + sz.w * 0.28, peek) + Math.sin(t * 0.003) * 1.5;
      drawSprite(g, "ghost_head", x, shoulderY(c) - hh * 0.1, { alpha, height: hh, anchor: "center", rot: lerp(0.1, 0.4, peek), shade: lerp(0.45, 0, peek), soft: 0.2 });
    },
  },
  {
    id: "observer", name: "Tall figure motionless in the far corner", duration: 32000,
    darkness: (p) => 0.15 * ss(0, 0.5, p) * (1 - ss(0.92, 1, p)),
    draw: ({ g, w, h, p }) => {
      const a = ss(0, 0.55, p) * (1 - ss(0.9, 1, p));
      const gr = g.createRadialGradient(w * 0.06, h * 0.6, 0, w * 0.06, h * 0.6, h * 0.7);
      gr.addColorStop(0, `rgba(0,0,0,${0.55 * a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w * 0.5, h);
      drawSprite(g, "tall", w * 0.09, h * 0.92, { alpha: 0.9 * a, height: h * 0.62, soft: 0.6, shade: 0.45 });
    },
  },
  {
    id: "crawl", name: "Figure crawls across the wall behind you", duration: 15000,
    darkness: (p) => 0.1 * bump(p, 0.05, 0.95),
    glitchAt: [0.5],
    draw: ({ g, w, h, p, t }) => {
      const q = Math.floor(p * 46) / 46 + clamp((p * 46) % 1) * 0.015; // stop-motion steps
      const x = lerp(1.18, -0.18, q) * w, a = 0.92 * ss(0, 0.08, p) * (1 - ss(0.92, 1, p));
      const wob = Math.sin(t * 0.02) * 0.03;
      drawSprite(g, "ghost", x, h * 0.5, { alpha: a, height: h * 0.42, anchor: "center", rot: -Math.PI / 2 + wob, soft: 0.5, shade: 0.35 });
    },
  },
  {
    id: "ghost", name: "Pale figure rushes past your chair", duration: 4500,
    darkness: (p) => 0.2 * ss(0, 0.2, p) * (1 - ss(0.7, 1, p)),
    glitchAt: [0.3],
    draw: ({ g, w, h, p }) => {
      for (let i = 4; i >= 0; i--) {
        const q = clamp(p - i * 0.025), e = q * q * (3 - 2 * q);
        const a = 0.7 * ss(0, 0.1, p) * (1 - ss(0.85, 1, p)) * (1 - i * 0.2);
        drawSprite(g, "ghost", lerp(1.2, -0.25, e) * w, h * 0.99, { alpha: a, height: h * 0.72, rot: -0.1, soft: 0.3 + i * 0.15, blend: "screen" });
      }
    },
  },
  {
    id: "door", name: "Silhouette peeks through the doorway", duration: 22000,
    darkness: (p) => 0.1 * bump(p, 0.05, 0.9),
    glitchAt: [0.12, 0.4, 0.62],
    draw: ({ g, w, h, p, doorX }) => {
      const x0 = doorX * w, dw = w * 0.17, y0 = h * 0.2, dh = h * 0.68;
      const da = 0.9 * ss(0, 0.08, p) * (1 - ss(0.94, 1, p));
      const gr = g.createLinearGradient(x0, 0, x0 + dw, 0);
      gr.addColorStop(0, `rgba(0,0,0,${da})`); gr.addColorStop(1, `rgba(6,4,6,${da})`);
      g.fillStyle = gr; g.fillRect(x0, y0, dw, dh);
      g.strokeStyle = `rgba(60,42,36,${0.7 * da})`; g.lineWidth = 4; g.strokeRect(x0, y0, dw, dh);
      const peek = clamp(bump(p, 0.12, 0.3, 0.06) + bump(p, 0.4, 0.52, 0.05) + bump(p, 0.62, 0.84, 0.06));
      g.save(); g.beginPath(); g.rect(x0 + 2, y0, dw - 2, dh); g.clip();
      drawSprite(g, "tall_head", x0 + dw * lerp(-0.25, 0.42, peek), y0 + dh * 0.42, { alpha: 0.98 * da, height: dh * 0.62, anchor: "center", rot: -0.18 * peek, soft: 0.45, shade: lerp(0.8, 0.2, peek) });
      g.restore();
    },
  },
  {
    id: "approach", name: "Pale figure approaches from behind and vanishes", duration: 20000,
    darkness: (p) => (p < 0.82 ? 0.2 * ss(0, 0.8, p) : 0.2 * (1 - ss(0.82, 0.9, p))),
    glitchAt: [0.82],
    draw: ({ g, w, h, p, t, person }) => {
      if (p >= 0.82) return;
      const k = ss(0, 0.8, p);
      let a = 0.95 * ss(0, 0.15, p);
      if (p > 0.77) a *= Math.sin(t * 0.06) > -0.2 ? 1 : 0;
      drawSprite(g, "ghost", (person.cx - 0.015 + Math.sin(p * 5) * 0.012) * w, lerp(0.8, 1.22, k) * h, {
        alpha: a, height: lerp(0.36, 1.1, k) * h, rot: Math.sin(t * 0.0021) * 0.025, soft: 0.9 * (1 - k), shade: lerp(0.7, 0.1, k),
      });
    },
  },
  {
    id: "eyes", name: "Glowing eyes in the dark behind your head", duration: 10000,
    darkness: (p) => 0.2 * bump(p, 0.05, 0.9, 0.1),
    draw: ({ g, w, h, p, person }) => {
      const a = ss(0.1, 0.3, p) * (1 - ss(0.78, 0.9, p));
      const blink = 1 - bump(p, 0.5, 0.53, 0.01) - bump(p, 0.62, 0.65, 0.01);
      const x = (person.cx + 0.14) * w, y = person.minY * h - h * 0.02;
      eyePocket(g, x, y, h * 0.3, a);
      glowEyes(g, x, y, w * 0.05, w * 0.014, w * 0.008, a, clamp(blink, 0.04, 1));
    },
  },
  {
    id: "hand", name: "Clawed hand reaches for your shoulder", duration: 15000,
    darkness: (p) => 0.1 * bump(p, 0.05, 0.9),
    glitchAt: [0.7],
    draw: (c) => {
      const { g, w, h, p, t, person } = c;
      const r = ss(0.1, 0.7, p) * (1 - ss(0.82, 1, p)), alpha = 0.96 * ss(0, 0.1, p);
      const bx = w * 1.1, by = h * 0.08;
      const gx = person.maxX * w - (person.maxX - person.minX) * w * 0.08, gy = shoulderY(c) - h * 0.03;
      const tx = lerp(bx - w * 0.05, gx, r), ty = lerp(by + h * 0.04, gy, r);
      const d = Math.atan2(ty - by, tx - bx), hh = h * 0.28;
      const wx = tx - Math.cos(d) * hh * 0.92, wy = ty - Math.sin(d) * hh * 0.92;
      // dark sleeve from the edge of frame to the wrist
      const nx = -Math.sin(d), ny = Math.cos(d), sw0 = h * 0.09, sw1 = h * 0.055;
      g.save(); g.globalAlpha = alpha; g.fillStyle = "rgb(12,12,16)";
      g.beginPath(); g.moveTo(bx + nx * sw0, by + ny * sw0); g.lineTo(wx + nx * sw1, wy + ny * sw1);
      g.lineTo(wx - nx * sw1, wy - ny * sw1); g.lineTo(bx - nx * sw0, by - ny * sw0); g.closePath(); g.fill(); g.restore();
      drawSprite(g, "hand_l", wx, wy, { alpha, height: hh, anchor: "top", rot: d - Math.PI / 2 + Math.sin(t * 0.004) * 0.07, soft: 0.05, shade: 0 });
    },
  },
  {
    id: "stare", name: "Tall figure stands right behind you, then vanishes", duration: 13000,
    darkness: (p) => (p < 0.78 ? 0.25 * ss(0, 0.5, p) : 0.25 * (1 - ss(0.78, 0.86, p))),
    glitchAt: [0.78],
    draw: ({ g, w, h, p, t, person }) => {
      if (p >= 0.78) return;
      let a = 0.97 * ss(0.03, 0.4, p);
      if (p > 0.74) a *= Math.sin(t * 0.07) > -0.3 ? 1 : 0;
      const Hf = h * 1.4, top = person.minY * h - h * 0.14;
      drawSprite(g, "tall", (person.cx - 0.03) * w, top, { alpha: a, height: Hf, anchor: "top", soft: 0.25, shade: lerp(0.7, 0, ss(0.2, 0.55, p)) });
    },
  },
];
