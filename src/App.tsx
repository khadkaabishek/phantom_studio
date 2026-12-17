import { useEffect, useRef, useState } from "react";
import { useCamera } from "./useCamera";
import { Pipeline, type Snapshot } from "./pipeline";
import { createSegmenter } from "./segmentation";
import { SCENES } from "./scenes";

const EMPTY: Snapshot = { fps: 0, streamTracks: 0, seg: "loading", segMsg: "", active: [], log: [], auto: false };

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pipe = useRef<Pipeline | null>(null);
  const cam = useCamera();
  const active = cam.status === "active";
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [lightsOff, setLightsOff] = useState(0.75);
  const [dimMe, setDimMe] = useState(0.15);
  const [doorX, setDoorX] = useState(0.7);
  const [popupMsg, setPopupMsg] = useState("");
  const [invert, setInvert] = useState(false);
  const [auto, setAuto] = useState(false);
  const [minGap, setMinGap] = useState(8);
  const [maxGap, setMaxGap] = useState(25);
  const [seed, setSeed] = useState("");

  useEffect(() => {
    const video = cam.videoRef.current, canvas = canvasRef.current;
    if (!video || !canvas) return;
    const p = new Pipeline(video, canvas);
    pipe.current = p;
    if (import.meta.env.DEV) (window as unknown as { __pipe?: Pipeline }).__pipe = p; // test hook (dev only)
    let disposed = false;
    createSegmenter()
      .then((s) => { if (disposed) s.close(); else p.setSegmenter(s); })
      .catch((e: Error) => { if (!disposed) p.setFallback(e.message); });
    const iv = setInterval(() => setSnap(p.snapshot()), 400);
    return () => { disposed = true; clearInterval(iv); p.dispose(); pipe.current = null; };
  }, [cam.videoRef]);

  useEffect(() => { if (active) pipe.current?.start(); else pipe.current?.stop(); }, [active]);
  useEffect(() => { if (pipe.current) { pipe.current.lightsOff = lightsOff; pipe.current.dimMe = dimMe; pipe.current.doorX = doorX; } }, [lightsOff, dimMe, doorX]);
  useEffect(() => { if (pipe.current) pipe.current.invertMask = invert; }, [invert]);
  useEffect(() => {
    const h = pipe.current?.haunt; if (!h) return;
    h.minGapSec = minGap; h.maxGapSec = Math.max(minGap, maxGap); h.setSeed(seed);
  }, [minGap, maxGap, seed]);
  useEffect(() => { pipe.current?.haunt.setAuto(auto && active, performance.now()); }, [auto, active]);

  const trigger = (id: string) => pipe.current?.haunt.trigger(id, performance.now());
  const randomize = () => trigger(SCENES[Math.floor(Math.random() * SCENES.length)].id);
  const openOutput = () => {
    const stream = pipe.current?.getStream();
    if (!stream) { setPopupMsg("Start the camera first."); return; }
    const w = window.open("", "phantom-output", "width=1280,height=720");
    if (!w) { setPopupMsg("Your browser blocked the pop-up. Allow pop-ups for localhost and try again."); return; }
    setPopupMsg("");
    w.document.title = "Phantom Output";
    w.document.body.style.cssText = "margin:0;background:#000;overflow:hidden";
    const v = w.document.createElement("video");
    v.style.cssText = "width:100vw;height:100vh;object-fit:contain;display:block";
    v.muted = true; v.autoplay = true; v.playsInline = true; v.srcObject = stream;
    w.document.body.replaceChildren(v);
    void v.play().catch(() => {});
  };
  const panic = () => { pipe.current?.panic(); setAuto(false); };

  const statusText = { idle: "Camera off", requesting: "Waiting for permission", active: "Camera on", denied: "Permission denied", error: "Camera error" }[cam.status];
  const segText = { loading: "Loading model", active: "Segmentation on", fallback: "Approximate mask" }[snap.seg];

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">Phantom Studio</div>
        <div className="statuses">
          <span className={`pill ${active ? "live" : ""}`}><i className="dot" /> {statusText}</span>
          <span className={`pill ${snap.seg === "active" ? "live" : ""}`} title={snap.segMsg}>{segText}</span>
          <span className="pill">Render {snap.fps} fps</span>
          <span className="pill">Stream {snap.streamTracks ? "ready" : "off"}</span>
        </div>
      </header>

      <main className="stage">
        <section className="panel">
          <h2>Camera input</h2>
          <div className="frame"><video ref={cam.videoRef} muted playsInline />{!active && <p className="placeholder">No camera running</p>}</div>
        </section>
        <section className="panel">
          <h2>Processed output</h2>
          <div className="frame"><canvas ref={canvasRef} />{!active && <p className="placeholder">Start the camera to see output</p>}</div>
        </section>
      </main>

      <footer className="controls">
        <select value={cam.deviceId} onChange={(e) => cam.setDeviceId(e.target.value)} disabled={active || cam.status === "requesting"} aria-label="Select camera">
          <option value="">Default camera</option>
          {cam.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
        </select>
        <button onClick={cam.start} disabled={active || cam.status === "requesting"}>Start camera</button>
        <button className="danger" onClick={cam.stop} disabled={!active}>Stop camera</button>
        <button onClick={openOutput} disabled={!active} title="A window containing only the processed video, for OBS Window Capture">Open clean output</button>
        <span className="spacer" />
        <button className="panic" onClick={panic}>Panic stop</button>
      </footer>
      {popupMsg && <div className="error" role="status">{popupMsg}</div>}
      {cam.error && <div className="error" role="alert">{cam.error}</div>}
      {snap.seg === "fallback" && <div className="error" role="status">Using an approximate centre mask: {snap.segMsg}</div>}

      <section className="scenes">
        <h2>Scenes</h2>
        <div className="grid">
          {SCENES.map((s, i) => {
            const run = snap.active.find((a) => a.id === s.id);
            return (
              <button key={s.id} onClick={() => trigger(s.id)} disabled={!active} className="scene">
                <span className="n">{i + 1}</span><span>{s.name}</span>
                {run && <i className="bar" style={{ width: `${run.progress * 100}%` }} />}
              </button>
            );
          })}
        </div>
        <div className="row">
          <button onClick={randomize} disabled={!active}>Random scene</button>
          <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Auto haunt</label>
          <label>every <input type="number" min={3} max={300} value={minGap} onChange={(e) => setMinGap(+e.target.value)} /> to <input type="number" min={3} max={600} value={maxGap} onChange={(e) => setMaxGap(+e.target.value)} /> s</label>
          <label>seed <input type="text" value={seed} placeholder="random" onChange={(e) => setSeed(e.target.value)} /></label>
        </div>
        <div className="row">
          <label>Lights-off <input type="range" min={0} max={1} step={0.05} value={lightsOff} onChange={(e) => setLightsOff(+e.target.value)} /></label>
          <label>Dim me <input type="range" min={0} max={0.6} step={0.05} value={dimMe} onChange={(e) => setDimMe(+e.target.value)} /></label>
          <label>Doorway position <input type="range" min={0.05} max={0.8} step={0.01} value={doorX} onChange={(e) => setDoorX(+e.target.value)} /></label>
          <label><input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Invert mask</label>
        </div>
        <ul className="log">{snap.log.length ? snap.log.map((l, i) => <li key={i}>{l}</li>) : <li>No events yet</li>}</ul>
      </section>
    </div>
  );
}
