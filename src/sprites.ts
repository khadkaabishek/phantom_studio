// Character sprites cut out of the reference images (public/sprites/*.png).
const NAMES = ["ghost", "tall", "ghost_head", "tall_head", "hand_r", "hand_l"] as const;
export type SpriteName = (typeof NAMES)[number];

interface Sprite { img: HTMLImageElement; soft: HTMLCanvasElement | null; w: number; h: number }
const store: Partial<Record<SpriteName, Sprite>> = {};
const scratch = document.createElement("canvas");

for (const n of NAMES) {
  const img = new Image();
  img.onload = () => {
    // "Soft" copy (down/up-scaled) imitates a webcam's softness and out-of-focus depth.
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(img.width * 0.28)); small.height = Math.max(1, Math.round(img.height * 0.28));
    small.getContext("2d")!.drawImage(img, 0, 0, small.width, small.height);
    const soft = document.createElement("canvas"); soft.width = img.width; soft.height = img.height;
    const sg = soft.getContext("2d")!; sg.imageSmoothingQuality = "high"; sg.drawImage(small, 0, 0, soft.width, soft.height);
    store[n] = { img, soft, w: img.width, h: img.height };
  };
  img.src = `/sprites/${n}.png`;
}

export interface SprOpts {
  alpha: number;
  height: number;             // drawn height in px
  anchor?: "bottom" | "center" | "top";
  rot?: number;               // radians
  flip?: boolean;
  soft?: number;              // 0 sharp .. 1 very soft (depth of field)
  shade?: number;             // 0 normal .. 1 pure black silhouette
  blend?: GlobalCompositeOperation;
}

export const spritesReady = () => NAMES.every((n) => store[n]);

export function drawSprite(g: CanvasRenderingContext2D, name: SpriteName, x: number, y: number, o: SprOpts) {
  const s = store[name];
  if (!s || o.alpha <= 0.003) return;
  const sc = o.height / s.h, dw = s.w * sc, dh = o.height;
  const ay = o.anchor === "center" ? dh / 2 : o.anchor === "top" ? 0 : dh;
  let src: CanvasImageSource = s.img;
  const soft = o.soft ?? 0;
  if (o.shade && o.shade > 0.01) {
    // Darken only the sprite's own pixels on a scratch canvas.
    scratch.width = s.w; scratch.height = s.h;
    const c = scratch.getContext("2d")!;
    c.drawImage(soft > 0.5 && s.soft ? s.soft : s.img, 0, 0);
    c.globalCompositeOperation = "source-atop"; c.fillStyle = `rgba(0,0,0,${o.shade})`; c.fillRect(0, 0, s.w, s.h);
    src = scratch;
  }
  g.save();
  g.translate(x, y); if (o.rot) g.rotate(o.rot); if (o.flip) g.scale(-1, 1);
  g.globalCompositeOperation = o.blend ?? "source-over";
  g.imageSmoothingQuality = "high";
  if (src === scratch || soft <= 0.01 || !s.soft) {
    g.globalAlpha = Math.min(1, o.alpha); g.drawImage(src, -dw / 2, -ay, dw, dh);
  } else {
    g.globalAlpha = Math.min(1, o.alpha * soft); g.drawImage(s.soft, -dw / 2, -ay, dw, dh);
    g.globalAlpha = Math.min(1, o.alpha * (1 - soft * 0.6)); g.drawImage(s.img, -dw / 2, -ay, dw, dh);
  }
  g.restore();
}

export function spriteSize(name: SpriteName, height: number) {
  const s = store[name]; return s ? { w: (s.w / s.h) * height, h: height } : { w: height * 0.3, h: height };
}
