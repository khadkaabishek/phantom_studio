import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { Haunt, type ActiveInfo } from "./haunt";
import type { Person } from "./scenes";

export type SegState = "loading" | "active" | "fallback";
export interface Snapshot { fps: number; streamTracks: number; seg: SegState; segMsg: string; active: ActiveInfo[]; log: string[]; auto: boolean }

const LIGHTS_OFF: [number, number, number] = [0.221, 0.21, 0.195];
const DEFAULT_PERSON: Person = { cx: 0.5, minX: 0.24, maxX: 0.76, minY: 0.27, maxY: 1 };
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One RAF loop: video -> segmentation -> scene backdrop -> person on top -> captureStream canvas. */
export class Pipeline {
  readonly haunt = new Haunt();
  /** 0 = room as it is, 1 = full 'lights off' grade measured from the user's dark-room photo. */
  lightsOff = 0.75;
  dimMe = 0.15;
  doorX = 0.7;
  invertMask = false;
  private segmenter: ImageSegmenter | null = null;
  private seg: SegState = "loading";
  private segMsg = "Loading model";
  private segErrors = 0;
  private lastVideoTime = -1;
  private framesSeg = 0;

  private ctx: CanvasRenderingContext2D;
  private fg = document.createElement("canvas");
  private fgCtx = this.fg.getContext("2d")!;
  private scratch = document.createElement("canvas");
  private mask = document.createElement("canvas");
  private maskCtx = this.mask.getContext("2d")!;
  private maskImg: ImageData | null = null;
  private ema = new Float32Array(0);
  private rowCnt = new Uint16Array(0); private colCnt = new Uint16Array(0); private rowSum = new Float32Array(0);
  private person: Person = { ...DEFAULT_PERSON };
  private vignette: CanvasGradient | null = null; private vigKey = "";

  private raf = 0; private running = false; private stream: MediaStream | null = null;
  private frames = 0; private lastStat = 0; private fps = 0;

  constructor(private video: HTMLVideoElement, private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.useFallbackMask();
  }

  setSegmenter(s: ImageSegmenter) { this.segmenter = s; this.seg = "active"; this.segMsg = "MediaPipe selfie segmenter"; this.segErrors = 0; }
  setFallback(msg: string) { this.segmenter = null; this.seg = "fallback"; this.segMsg = msg; this.useFallbackMask(); }

  start() {
    if (this.running) return;
    this.running = true;
    this.stream = this.canvas.captureStream(30);
    this.lastStat = performance.now(); this.frames = 0;
    const loop = (now: number) => { if (!this.running) return; this.frame(now); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false; cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null;
    this.fps = 0; this.lastVideoTime = -1;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  getStream() { return this.stream; }

  panic() { this.haunt.stopAll(); }

  dispose() { this.stop(); this.segmenter?.close(); this.segmenter = null; }

  snapshot(): Snapshot {
    const now = performance.now();
    return { fps: this.fps, streamTracks: this.stream?.getVideoTracks().length ?? 0, seg: this.seg, segMsg: this.segMsg, active: this.haunt.info(now), log: [...this.haunt.log], auto: this.haunt.autoEnabled };
  }

  // ---- internals ----
  private useFallbackMask() {
    this.mask.width = 256; this.mask.height = 144;
    const g = this.maskCtx; g.clearRect(0, 0, 256, 144);
    g.fillStyle = "#fff"; g.shadowColor = "#fff"; g.shadowBlur = 10;
    g.beginPath(); g.ellipse(128, 60, 28, 22, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(128, 144, 66, 58, 0, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    this.maskImg = null; this.person = { ...DEFAULT_PERSON };
  }

  private updateMask(arr: Float32Array, mw: number, mh: number) {
    if (!this.maskImg || this.mask.width !== mw || this.mask.height !== mh || this.ema.length !== mw * mh) {
      this.mask.width = mw; this.mask.height = mh;
      this.maskImg = this.maskCtx.createImageData(mw, mh);
      this.maskImg.data.fill(255);
      this.ema = new Float32Array(mw * mh); this.rowCnt = new Uint16Array(mh); this.colCnt = new Uint16Array(mw); this.rowSum = new Float32Array(mh);
    }
    const d = this.maskImg.data, ema = this.ema;
    this.rowCnt.fill(0); this.colCnt.fill(0); this.rowSum.fill(0);
    let top = 0, topN = 0, mid = 0, midN = 0;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = y * mw + x;
        const raw = this.invertMask ? 1 - arr[i] : arr[i];
        const e = (ema[i] = ema[i] * 0.45 + raw * 0.55);   // temporal smoothing
        const a = ss(0.3, 0.7, e);                         // soft edge
        d[i * 4 + 3] = a * 255;
        if (a > 0.5) { this.rowCnt[y]++; this.colCnt[x]++; this.rowSum[y] += x; }
        if (y < mh * 0.08) { top += e; topN++; }
        else if (y > mh * 0.4 && x > mw * 0.35 && x < mw * 0.65) { mid += e; midN++; }
      }
    }
    this.maskCtx.putImageData(this.maskImg, 0, 0);

    // One-time sanity check: if the top border is "person" and the centre is not, the mask is inverted.
    if (++this.framesSeg === 20 && top / topN > 0.6 && mid / midN < 0.4) { this.invertMask = !this.invertMask; ema.fill(0); }

    const first = (a: Uint16Array, th: number) => a.findIndex((v) => v >= th);
    const minY = first(this.rowCnt, 3), minX = first(this.colCnt, 3);
    const maxY = this.rowCnt.length - 1 - [...this.rowCnt].reverse().findIndex((v) => v >= 3);
    const maxX = this.colCnt.length - 1 - [...this.colCnt].reverse().findIndex((v) => v >= 3);
    if (minY >= 0 && minX >= 0 && maxY - minY > mh * 0.1) {
      let sx = 0, n = 0;
      for (let y = minY; y < Math.min(mh, minY + Math.ceil((maxY - minY) * 0.12)); y++) { sx += this.rowSum[y]; n += this.rowCnt[y]; }
      const t: Person = { cx: n ? sx / n / mw : 0.5, minX: minX / mw, maxX: (maxX + 1) / mw, minY: minY / mh, maxY: (maxY + 1) / mh };
      const k = 0.15, p = this.person;
      p.cx += (t.cx - p.cx) * k; p.minX += (t.minX - p.minX) * k; p.maxX += (t.maxX - p.maxX) * k; p.minY += (t.minY - p.minY) * k; p.maxY += (t.maxY - p.maxY) * k;
    }
  }

  private segment(now: number) {
    const v = this.video;
    if (!this.segmenter || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    try {
      this.segmenter.segmentForVideo(v, now, (res) => {
        const masks = res.confidenceMasks;
        if (!masks || masks.length === 0) return;
        const m = masks.length > 1 ? masks[1] : masks[0];
        this.updateMask(m.getAsFloat32Array(), m.width, m.height);
      });
      this.segErrors = 0;
    } catch (e) {
      if (++this.segErrors >= 5) this.setFallback(`Segmentation failed: ${(e as Error).message}`);
    }
  }

  private frame(now: number) {
    const v = this.video, c = this.canvas, g = this.ctx;
    if (v.readyState < 2 || v.videoWidth === 0) return;
    const w = v.videoWidth, h = v.videoHeight;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.fg.width = w; this.fg.height = h; this.vignette = null; }

    this.segment(now);
    this.haunt.update(now);

    // 1. backdrop: dimmed room
    g.globalCompositeOperation = "source-over";
    g.drawImage(v, 0, 0, w, h);
    // Lights-off grade: per-channel ratio measured between the user's lit and dark room photos.
    const k = this.lightsOff;
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${Math.round(255 * (1 - (1 - LIGHTS_OFF[0]) * k))},${Math.round(255 * (1 - (1 - LIGHTS_OFF[1]) * k))},${Math.round(255 * (1 - (1 - LIGHTS_OFF[2]) * k))})`;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
    const extra = this.haunt.darkness(now);
    if (extra > 0) { g.fillStyle = `rgba(0,0,0,${extra})`; g.fillRect(0, 0, w, h); }
    const key = `${w}x${h}`;
    if (!this.vignette || this.vigKey !== key) {
      this.vigKey = key;
      this.vignette = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.65);
      this.vignette.addColorStop(0, "rgba(0,0,0,0)"); this.vignette.addColorStop(1, "rgba(0,0,0,0.45)");
    }
    g.fillStyle = this.vignette; g.fillRect(0, 0, w, h);

    // 2. entities behind the person
    this.haunt.draw(g, w, h, this.person, now, this.doorX);

    // 3. person on top, untouched
    const f = this.fgCtx;
    f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, w, h);
    f.drawImage(v, 0, 0, w, h);
    f.globalCompositeOperation = "destination-in";
    f.imageSmoothingQuality = "high";
    f.drawImage(this.mask, 0, 0, w, h);
    if (this.dimMe > 0) { f.globalCompositeOperation = "source-atop"; f.fillStyle = `rgba(6,10,22,${this.dimMe})`; f.fillRect(0, 0, w, h); }
    f.globalCompositeOperation = "source-over";
    g.drawImage(this.fg, 0, 0);

    // 4. brief VHS glitch
    if (now < this.haunt.glitchUntil) this.glitch(w, h);

    this.frames++;
    if (now - this.lastStat >= 1000) { this.fps = Math.round((this.frames * 1000) / (now - this.lastStat)); this.frames = 0; this.lastStat = now; }
  }

  private glitch(w: number, h: number) {
    const s = this.scratch; if (s.width !== w || s.height !== h) { s.width = w; s.height = h; }
    s.getContext("2d")!.drawImage(this.canvas, 0, 0);
    const g = this.ctx;
    for (let i = 0; i < 6; i++) {
      const sy = Math.random() * h, sh = h * (0.02 + Math.random() * 0.07), off = (Math.random() - 0.5) * w * 0.06;
      g.drawImage(s, 0, sy, w, sh, off, sy, w, sh);
    }
    g.fillStyle = "rgba(255,255,255,0.07)";
    for (let i = 0; i < 12; i++) g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2);
  }
}
