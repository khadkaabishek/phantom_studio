import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "requesting" | "active" | "denied" | "error";

export interface CameraDevice {
  deviceId: string;
  label: string;
}

export interface UseCamera {
  status: CameraStatus;
  error: string | null;
  devices: CameraDevice[];
  deviceId: string;
  setDeviceId: (id: string) => void;
  videoRef: React.RefObject<HTMLVideoElement>;
  start: () => Promise<void>;
  stop: () => void;
}

const WIDTH = 1280;
const HEIGHT = 720;

export function useCamera(): UseCamera {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [deviceId, setDeviceId] = useState("");

  const refreshDevices = useCallback(async () => {
    const all = await navigator.mediaDevices.enumerateDevices();
    setDevices(
      all
        .filter((d) => d.kind === "videoinput")
        .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }))
    );
  }, []);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setError("This browser does not support camera access.");
      return;
    }
    // Release any previous stream before opening a new one.
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatus("requesting");
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: WIDTH },
          height: { ideal: HEIGHT },
          frameRate: { ideal: 30 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      // Labels are only available after permission is granted.
      await refreshDevices();
      const active = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (active) setDeviceId(active);
      setStatus("active");
    } catch (e) {
      const err = e as DOMException;
      if (err.name === "NotAllowedError" || err.name === "SecurityError") {
        setStatus("denied");
        setError(
          "Camera permission was denied. Allow camera access for localhost in your browser's site settings (and in macOS System Settings > Privacy & Security > Camera), then press Start Camera again."
        );
      } else if (err.name === "NotFoundError" || err.name === "OverconstrainedError") {
        setStatus("error");
        setError("The selected camera was not found. Choose another camera and try again.");
      } else if (err.name === "NotReadableError") {
        setStatus("error");
        setError("The camera is in use by another application. Close it and try again.");
      } else {
        setStatus("error");
        setError(`Could not start the camera: ${err.message || err.name}`);
      }
    }
  }, [deviceId, refreshDevices]);

  // Populate the list (labels may be blank until permission) and react to plug/unplug.
  useEffect(() => {
    if (!navigator.mediaDevices) return;
    refreshDevices().catch(() => {});
    navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
    return () => navigator.mediaDevices.removeEventListener("devicechange", refreshDevices);
  }, [refreshDevices]);

  // Shut the camera down when the page unloads or the component unmounts.
  useEffect(() => stop, [stop]);

  return { status, error, devices, deviceId, setDeviceId, videoRef, start, stop };
}
