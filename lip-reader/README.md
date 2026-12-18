# Lip reader

A browser page that opens the camera and shows, as text, what a person is saying when their voice can't be heard. It reads the movement of the lips and the facial expression. Everything runs in the browser; no video is uploaded.

## Open it

The camera only works on a secure page, so open it one of these ways:

- **From the published site** (GitHub Pages or any https host): `…/lip-reader/`
- **On your computer**: from the repository folder run `python3 -m http.server 8000`, then open <http://localhost:8000/lip-reader/>

It needs internet access the first time, to load the face-tracking model (about 4 MB).

## Use it

1. Press **Start camera**, face the camera in good light, and keep a relaxed, closed mouth for a moment while it calibrates.
2. Open **Phrases**, then **Start guided training**. Silently mouth each phrase shown on the video and pause. Three recordings per phrase is a good start.
3. Talk silently. Each phrase appears under **What they said** when the lips pause, tagged with the facial expression it was said with (smiling, surprised, sad and so on).
4. If a word is wrong, tap it and pick the right phrase. The reader learns from every correction.

**Speak aloud** reads the text with the device's voice, which helps someone who can't speak. **Settings** has a hold-to-talk mode (hold Space or the on-screen button), sensitivity, pause length and camera choice. **Live signals** shows lip movement, the mouth shapes seen (M·B·P, OO·W, AH, EE…) and expression scores.

Recordings are saved in the browser. Use **Export recordings** to keep them or move them to another browser.

## How it works

- **Face tracking**: [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) finds 478 face points and 52 muscle-movement scores ("blendshapes") on every frame.
- **Lip features**: lip opening, width, height, inner-mouth area and lip thickness (relative to the person's relaxed face), plus the mouth blendshapes (jaw open, funnel, pucker, roll, press, stretch…).
- **Speech detection**: a phrase starts when lip movement rises above the still-lips noise floor and ends after a pause.
- **Recognition**: each phrase is compared with your recordings using dynamic time warping, which lines up two movements even when one was said faster. Untrained phrases get a rough guess from the sequence of mouth shapes.
- **Expression**: smiling, surprised, sad, angry and disgusted scores from brows, eyes, cheeks, nose and mouth corners.

## Limits

Lip reading is hard even for trained people, because many sounds look alike on the lips (*pat*, *bat*, *mat*). This reader recognises a list of phrases that you record, not free speech. It works best with the same person, light and camera position as in training. Because you record the phrases yourself, it works in any language.

## Files

- `index.html` – page layout
- `style.css` – styles
- `core.js` – lip features, mouth shapes, expressions, speech detection and recognition (no DOM; also loads in Node)
- `app.js` – camera, face tracker, drawing and the interface
