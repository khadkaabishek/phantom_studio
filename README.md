# Phantom Studio

Local webcam haunting for video calls. Camera -> person segmentation -> procedural scenes behind you
-> canvas (`captureStream(30)`). No backend, no cloud, no recording; camera frames never leave your machine.

## Install and run (macOS, Node 18+)
```
npm install      # also copies the MediaPipe runtime and downloads the segmentation model
npm run dev
```
Open http://localhost:5173, press **Start camera**, allow access.
If the model download failed (offline), run `npm run setup` again when online. Until then the app
runs with an approximate centre mask (see the "Approximate mask" badge).

## Scenes (buttons 1-10, or Auto haunt)
1. Shadow walker stops and stares   2. Face peeks over your shoulder   3. Tall figure in the far corner
4. Shadow crawls across the wall    5. Pale figure rushes past your chair   6. Silhouette in the doorway
7. Dark figure approaches and vanishes   8. Glowing eyes behind your head   9. Shadow hand reaches for your shoulder
10. Figure stands right behind you, then vanishes

Auto haunt picks scenes at random intervals (min/max seconds), never repeats the last scene, and uses a
45 s per-scene cooldown. Enter a seed to make the sequence repeatable. **Panic stop** removes all scenes and
turns auto mode off instantly. Glitch flashes last about 0.2 s and only occur at scene moments.

## Look
The figures are cut-outs of the two reference characters (public/sprites). The room is graded using the brightness
ratio measured between your lit and lights-off photos. Sliders: **Lights-off** (room grade), **Dim me** (match your
lighting to the dark room), **Doorway position** (move the doorway to your real door).

## Troubleshooting
- Figures appear IN FRONT of you or the background looks cut out: tick **Invert mask**.

## Getting it into FaceTime, Zoom, Meet, Messenger
A browser page cannot create a camera device, so the bridge is OBS Studio's virtual camera:
1. Install OBS Studio. Start OBS Virtual Camera once and approve the system extension if macOS asks
   (System Settings > General > Login Items & Extensions > Camera Extensions, or Privacy & Security).
2. In Phantom Studio press **Start camera**, then **Open clean output**. A window opens containing only the video.
3. OBS > Sources > + > Window Capture > pick "Phantom Output". macOS requires OBS to have
   Screen & System Audio Recording permission (System Settings > Privacy & Security). Restart OBS after granting it.
4. Press **Start Virtual Camera** in OBS.
5. In the call app choose **OBS Virtual Camera**: FaceTime (menu bar > Video), Zoom / Meet / Messenger / Discord (camera settings).
Keep the main Phantom Studio window visible (not minimised or fully covered): Chrome pauses hidden pages.
If the feed freezes, start Chrome with: `open -a "Google Chrome" --args --disable-backgrounding-occluded-windows`
After Stop camera / Start camera, press **Open clean output** again (the stream is recreated).

## Status
Done: camera, segmentation integration, 10 scenes, seeded auto scheduler, glitch effect, panic stop.
Not yet: audio engine, separate clean output window, quality presets, in-app OBS guide, manual placement.
