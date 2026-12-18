# Lip reader

One HTML file, `index.html`, that opens the camera and shows as text the sentences a person is saying when their voice can't be heard. It reads the movement of the lips and the facial expression. Everything runs in the browser; no video is uploaded.

## Open it

- **Double-click `index.html`** to open it in Chrome, Edge, Firefox or Safari, or
- serve it over https (for example GitHub Pages) and open `…/lip-reader/`, or
- from the repository folder run `python3 -m http.server 8000`, then open <http://localhost:8000/lip-reader/>.

It needs internet access the first time, to load the face-tracking model (about 4 MB).

## Use it

1. Press **Start camera**, face the camera in good light, and keep a relaxed, closed mouth for a moment while it calibrates.
2. Open **Words** and press **Start guided training**. Silently mouth each word shown on the video, then pause. Three recordings per word is a good start. A set of 30 core words (I, you, want, need, water, help, doctor…) is preloaded; add your own in any language.
3. Mouth whole sentences made of those words, in any order, then pause. Each sentence appears under **What they said** and as a subtitle on the video, tagged with the facial expression it was said with.
4. If a word is wrong, tap it and pick the right one. The reader learns from that exact stretch of lip movement, so accuracy improves as you use it.

**Speak aloud** reads the text with the device's voice. **Settings** switches between reading sentences and reading one whole recorded phrase at a time, and has a hold-to-talk mode (hold Space or the on-screen button), sensitivity, pause length and camera choice. **Live signals** shows lip movement, the mouth shapes seen (M·B·P, OO·W, AH, EE…) and expression scores. Recordings are saved in the browser; **Export recordings** keeps them or moves them to another browser.

## How it works

- **Face tracking**: [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) finds 478 face points and 52 muscle-movement scores on every frame.
- **Lip features**: lip opening, width, height, inner-mouth area and lip thickness relative to the person's relaxed face, plus the mouth movement scores.
- **Speech detection**: a sentence starts when lip movement rises above the still-lips level and ends after a pause.
- **Sentence reading**: each recorded word is a short movement template. A one-pass dynamic-programming search (connected-word matching, as used in classic connected-digit recognisers) finds the sequence of recorded words that best explains the whole sentence, stretching or squeezing each word in time and allowing pauses between words.
- **Expression**: smiling, surprised, sad, angry and disgusted scores from brows, eyes, cheeks, nose and mouth corners.

## Limits

Only recorded words can appear. No lip reader, human or computer, can reliably read every sentence from the lips alone: many sounds look the same on the lips (*pat*, *bat*, *mat*), and the best research systems, which need a Python server, still get about one word in five wrong on clean video. Accuracy here is best with the same person, light and camera position as the recordings, with clearly mouthed words, and drops as the vocabulary grows. Very short words (*with*, *a*, *the*) are the hardest. Because you record the words yourself, it works in any language.
