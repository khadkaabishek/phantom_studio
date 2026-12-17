import { SCENES, type Person, type Scene } from "./scenes";

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

interface Active { scene: Scene; start: number; lastP: number }
export interface ActiveInfo { id: string; name: string; progress: number }

/** Runs scenes, schedules random hauntings (seedable), and tells the pipeline when to glitch. */
export class Haunt {
  private active: Active[] = [];
  private rng: () => number = Math.random;
  private nextAt = 0;
  private recent: Record<string, number> = {};
  private last: string | null = null;
  glitchUntil = 0;
  autoEnabled = false;
  minGapSec = 8;
  maxGapSec = 25;
  log: string[] = [];

  setSeed(seed: string) { this.rng = seed.trim() ? mulberry32(hash(seed.trim())) : Math.random; }

  setAuto(on: boolean, now: number) {
    this.autoEnabled = on;
    if (on) this.nextAt = now + 2000 + this.rng() * this.gap();
  }

  trigger(id: string, now: number) {
    const scene = SCENES.find((s) => s.id === id);
    if (!scene) return;
    this.active.push({ scene, start: now, lastP: -1 });
    this.recent[id] = now; this.last = id;
    this.log.unshift(`${new Date().toLocaleTimeString()}  ${scene.name}`);
    this.log.length = Math.min(this.log.length, 6);
  }

  /** Panic: remove every scene, stop auto mode, clear glitches immediately. */
  stopAll() { this.active = []; this.autoEnabled = false; this.glitchUntil = 0; }

  private gap() { return (this.minGapSec + this.rng() * Math.max(0, this.maxGapSec - this.minGapSec)) * 1000; }

  update(now: number) {
    for (const a of this.active) {
      const p = (now - a.start) / a.scene.duration;
      for (const gp of a.scene.glitchAt ?? []) if (a.lastP < gp && p >= gp) this.glitchUntil = now + 220;
      a.lastP = p;
    }
    this.active = this.active.filter((a) => now - a.start < a.scene.duration);

    if (this.autoEnabled && this.active.length === 0 && now >= this.nextAt) {
      const pool = SCENES.filter((s) => s.id !== this.last && now - (this.recent[s.id] ?? -1e9) > 45000);
      const list = pool.length ? pool : SCENES.filter((s) => s.id !== this.last);
      // rarer high-impact scenes get lower weight
      const weight = (s: Scene) => (s.id === "stare" || s.id === "approach" ? 0.5 : 1);
      let r = this.rng() * list.reduce((n, s) => n + weight(s), 0);
      let pick = list[0];
      for (const s of list) { r -= weight(s); if (r <= 0) { pick = s; break; } }
      this.trigger(pick.id, now);
      this.nextAt = now + pick.duration + this.gap();
    }
  }

  darkness(now: number) {
    let d = 0;
    for (const a of this.active) d += a.scene.darkness(clamp01((now - a.start) / a.scene.duration));
    return Math.min(0.7, d);
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, person: Person, now: number, doorX: number) {
    for (const a of this.active) {
      const p = clamp01((now - a.start) / a.scene.duration);
      g.save();
      a.scene.draw({ g, w, h, p, t: now - a.start, person, doorX });
      g.restore();
    }
  }

  info(now: number): ActiveInfo[] {
    return this.active.map((a) => ({ id: a.scene.id, name: a.scene.name, progress: clamp01((now - a.start) / a.scene.duration) }));
  }
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
