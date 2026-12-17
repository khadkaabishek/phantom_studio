// Copies the MediaPipe WASM runtime and downloads the segmentation model into public/.
// Everything is served locally afterwards; camera data never leaves the machine.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";

const wasmSrc = "node_modules/@mediapipe/tasks-vision/wasm";
if (existsSync(wasmSrc)) {
  cpSync(wasmSrc, "public/wasm", { recursive: true });
  console.log("[setup] copied MediaPipe wasm runtime");
} else {
  console.warn("[setup] @mediapipe/tasks-vision not installed yet; run npm install");
}

const modelPath = "public/models/selfie_segmenter.tflite";
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
if (!existsSync(modelPath)) {
  try {
    const res = await fetch(modelUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    mkdirSync("public/models", { recursive: true });
    writeFileSync(modelPath, Buffer.from(await res.arrayBuffer()));
    console.log("[setup] downloaded selfie_segmenter.tflite");
  } catch (e) {
    console.warn(`[setup] model download failed (${e.message}). The app will use an approximate mask until you run "npm run setup" with network access.`);
  }
}
