# Interactive studio

Open the links next to the paper on the homepage. On a local checkout, serve the repository root with `python -m http.server 8100 --bind 127.0.0.1` and visit <http://127.0.0.1:8100/>. Browsers may restrict reading canvas pixels from file URLs. Everything runs locally using the existing samples.js, PNG triplets and fft.js. No model or new benchmark is involved.

- **Gain map** displays input MAE minus restored MAE at each pixel against the reference, in 8-bit RGB units. Positive values are green. The ±1 tolerance, edge threshold and 64-pixel search grid are visualization choices. Drag a region for RGB PSNR and the mean reduction in absolute RGB error. Jump to the tile with the greatest improvement or the highest remaining error. Share view preserves the sample, rectangle and opacity.
- **Blind test** randomizes two examples per task and the left/right assignment. Compare input and restoration by preference or identify the reference. Agreement excludes ties in preference or score. Scores are from the saved example metadata. After answering, click either image for linked 3× zoom. Open its gain map immediately or revisit any of the ten choices on the results screen. Answers are ephemeral and excluded from shared links.
- **Local FFT** analyzes a resized central square. The low-pass region is a square with equal horizontal and vertical radii. Spectra share a log-magnitude scale. Downloads include the six displayed panels. Only control settings are shareable. Start with a BSD68 reference or choose a local image. The central outline marks the retained frequencies. Local files and generated noise stay in memory.
- **Present** cycles through three or five tasks at one minute per slide. Start at the first slide for a full tour. Use arrow keys, the chapter menu, or share the current chapter. Drag the split to inspect a detail, or start the automatic sweep when reduced motion is off. Image scores are shown beside the full test-set means.

Each page opens in English. Chinese is available only for the current page after a manual switch. Reloading or opening a shared link starts in English. The homepage language switch translates explanatory text and common controls. English remains in the original video, diagram, citations and some generated chart annotations. When changing homepage copy, update the matching phrases in language.js and keep the entry links in experiments/site.html and index.html in sync.

## Browser checks

With Playwright and Chromium available, start the server above and run `node explore/check.cjs`. Set CHROME to a Chromium executable path if needed. SITE accepts an alternate base URL ending in a slash.
