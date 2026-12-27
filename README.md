# AdaIR — Adaptive All-in-One Image Restoration

**[Open the interactive project page](https://qtfyreg23.github.io/AdaIR-Project/)** · [Watch the 60-second film](https://qtfyreg23.github.io/AdaIR-Project/#filmTour) · [Paper](https://arxiv.org/abs/2403.14614) · [Official model and weights](https://github.com/c-yn/AdaIR)

[![Five restoration tasks demonstrated with the same checkpoint](film-cover.jpg)](https://qtfyreg23.github.io/AdaIR-Project/#filmTour)

This is an independent course reproduction of **Cui et al., ICLR 2025**. We used the authors’ AdaIR-5D checkpoint to study how one network handles haze, low light, rain, noise and motion blur. We recorded intermediate features and tested where restoration fails.

## Explore the experiments

- [Compare restored images](https://qtfyreg23.github.io/AdaIR-Project/#demo) — drag the divider, pinch or scroll to zoom, and inspect matching crops against the clean target.
- [Follow the signal](https://qtfyreg23.github.io/AdaIR-Project/#method) — step through six recorded inputs, the frequency split and the spatial and channel gates in decoder block 3.
- **Inspect individual gains** — open [the local page](index.html#gains) and go to Results → Which images lost quality? Switch between PSNR and SSIM, browse by test set or filter for drops. The 25 demo scenes and four exceptions have image comparisons.
- [Compare matched scenes](https://qtfyreg23.github.io/AdaIR-Project/#paired) — inspect rain and noise on 24 identical clean targets, with synchronized dividers and residual spectra.
- [Explore the frequency lab](https://qtfyreg23.github.io/AdaIR-Project/#lab) — inspect the learned masks or try a separate [browser FFT](https://qtfyreg23.github.io/AdaIR-Project/#fft). The sliders change a grayscale signal experiment. Model predictions are precomputed.
- [Stress-test the model](https://qtfyreg23.github.io/AdaIR-Project/#tests) — compare seven noise levels, mixed degradations and [four exceptions](https://qtfyreg23.github.io/AdaIR-Project/#limits).

## Results

We evaluated 293 pairs on an NVIDIA GeForce RTX 5050 Laptop GPU in FP32, one image at a time. Scores are arithmetic means over saved 8-bit RGB predictions. The published values come from [Table 5](https://arxiv.org/pdf/2403.14614#page=12).

| Dataset | Evaluated | Paper PSNR (dB) | Our PSNR (dB) | Our SSIM |
| --- | ---: | ---: | ---: | ---: |
| LOL-v1 | 15 / 15 | 23.00 | 23.00 | 0.8441 |
| BSD68, σ = 25 | 68 / 68 | 31.35 | 31.34 | 0.8887 |
| Rain100L | 100 / 100 | 38.02 | 38.00 | 0.9806 |
| SOTS-Outdoor | 100 / 500 | 30.53 | 30.30 | 0.9769 |
| GoPro | 10 / 1,111 | 28.12 | 28.00 | 0.8594 |

On the three full sets, mean PSNR was within 0.02 dB of the paper at the displayed precision. SOTS-Outdoor and GoPro used evenly spaced subsets. The 25 examples in the viewer were selected separately for inspection.

**What changed with resolution?** Across 1,014 instrumented runs, the first two decoder blocks always had empty low-frequency masks. In block 3, 48 masks were nonempty. In a separate [nine-size sweep](https://qtfyreg23.github.io/AdaIR-Project/#denseProbe), both scenes first retained four bins at 512 px. This observation is limited to the tested inputs and checkpoint.

**When did the metrics disagree?** Both scores rose on 289 of 293 images. Three SOTS-Outdoor images lost both PSNR and SSIM. On Rain100L image `rain-024`, PSNR fell by 0.90 dB while SSIM rose by 0.1027. These changes compare each restored output with its own degraded input, using the same clean target for both scores.

[Per-image scores](per-image.csv) · [Evaluation summary](evaluation.csv) · [Matched pairs](study/pairs.csv) · [Mask records](masks.csv) · [Attention checks](attention.csv) · [Resolution sweep](resolution.csv) · [Stress tests](summary.csv)

## Run locally

Clone the full repository and open [index.html](index.html). The static viewer needs no model weights, GPU or build step. To serve it over HTTP, run the following commands and visit [localhost:8000](http://localhost:8000/).

```sh
git clone https://github.com/qtfyreg23/AdaIR-Project.git
cd AdaIR-Project
python -m http.server 8000 --bind 127.0.0.1
```

## Source map

| Files | Purpose |
| --- | --- |
| [index.html](index.html), [site.css](site.css), [project.js](project.js) | Page layout, viewer, metrics and navigation |
| [gains.js](gains.js), [gains.css](gains.css), [scores.js](scores.js) | Per-image gain plots, image inspector and offline data generated from [per-image.csv](per-image.csv) |
| [insights.js](insights.js), [studio.js](studio.js), [visuals.js](visuals.js) | Paper comparisons, recorded animation, shared scenes and canvas effects |
| [fft.js](fft.js), [lab.js](lab.js), [tour.js](tour.js) | Fourier transform, trace viewer, resolution plot and film chapters |
| [assets](assets), [trace](trace), [study](study), [limits](limits) | Saved images, model recordings, paired data and failure cases |
| [architecture.drawio](architecture.drawio), [architecture.svg](architecture.svg), [adair.mp4](adair.mp4) | Editable diagram, web figure and original silent film |
| [experiments](experiments) | Dataset preparation, inference, analysis, page export, film rendering and browser tests |

For installation, inputs, execution order and verification, see the **[reproduction guide](experiments/README.md)**. The repository includes our code and selected outputs. Obtain the official model, checkpoint and complete datasets separately from their providers.

## Attribution

Yuning Cui, Syed Waqas Zamir, Salman Khan, Alois Knoll, Mubarak Shah and Fahad Shahbaz Khan. *AdaIR: Adaptive All-in-One Image Restoration via Frequency Mining and Modulation*. ICLR 2025.

The original authors developed AdaIR. Our contributions are the independent evaluation, supplementary experiments, feature visualizations, diagram, film and interactive page. Dataset imagery and upstream software remain subject to their respective terms. See the [authors’ dataset guide](https://github.com/c-yn/AdaIR/blob/main/INSTALL.md) and [BibTeX entry](https://qtfyreg23.github.io/AdaIR-Project/#citation).
