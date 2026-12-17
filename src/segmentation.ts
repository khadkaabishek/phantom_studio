import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";

const MODEL_URL = "/models/selfie_segmenter.tflite";

/** Loads the local MediaPipe selfie segmenter. Throws a readable Error on any failure. */
export async function createSegmenter(): Promise<ImageSegmenter> {
  const head = await fetch(MODEL_URL).catch(() => null);
  const type = head?.headers.get("content-type") ?? "";
  if (!head || !head.ok || type.includes("text/html")) {
    throw new Error('Model file missing at public/models/selfie_segmenter.tflite. Run "npm run setup" while online.');
  }
  const fileset = await FilesetResolver.forVisionTasks("/wasm");
  const make = (delegate: "GPU" | "CPU") =>
    ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  try { return await make("GPU"); } catch { return await make("CPU"); }
}
