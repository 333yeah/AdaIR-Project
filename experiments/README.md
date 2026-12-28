# Reproduction guide

Run commands from the **repository root**. Use a fresh checkout for recomputation. Several exporters replace files at the root that are served by GitHub Pages. The released site already contains the rendered assets. Inference and film creation are optional.

## Local setup

The original run used Windows, Python 3.12.3, PyTorch 2.8.0 with CUDA 12.8 and a GeForce RTX 5050 Laptop GPU. [requirements.txt](requirements.txt) records the experiment environment. The commands below install the main inference dependencies in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cu128
python -m pip install einops numpy pillow scikit-image
python experiments/init_workspace.py
git clone https://github.com/c-yn/AdaIR.git third_party/AdaIR
git -C third_party/AdaIR checkout ccb8b98e49614e07badd0641e5163fa7635c2f02
```

Download the five-task checkpoint from the [official release links](https://github.com/c-yn/AdaIR) and save it as `checkpoints/adair5d.ckpt`. Run `python experiments/inference.py` for the single-image test. The default input is the scikit-image astronaut with Gaussian noise at σ = 25. Outputs and timing go to `results/phase1/`.

## Evaluation inputs

Use the [authors’ data guide](https://github.com/c-yn/AdaIR/blob/main/INSTALL.md) and respect the dataset providers’ terms. Either populate the prepared folders below or use [prepare.py](prepare.py) with the raw layout in its source. The optional [GoPro helper](get_gopro.py) uses Windows curl and fixed byte offsets for a specific ZIP. If the archive has changed, supply the prepared files instead.

| Folder under datasets/test | Clean images | Inputs |
| --- | ---: | --- |
| denoise/target | 68 | CBSD68 original JPGs. Noise is generated in code. |
| derain/target | 100 | derain/input |
| enhance/target | 15 | enhance/input |
| dehaze/target | 500 | dehaze/input |
| deblur/target | 1,111 | deblur/input |

Use matching file stems and PNG targets for paired inputs. Preserve dataset filenames for the saved selection and noise seeds. The helpers in [inputs](inputs) include the sample IDs and matched reference manifest. Initialization seeds these and the lab templates without overwriting existing runs.

## Evaluation and trace export

```powershell
python experiments/audit.py
python experiments/benchmark.py enhance denoise_25 derain
python experiments/benchmark.py dehaze
python experiments/benchmark.py deblur
python experiments/gallery.py
python experiments/verify_phase2.py
python experiments/phase3.py
python experiments/scale_probe.py
python experiments/check_attention.py
python experiments/pack_phase3.py
python experiments/verify_fft.py
python experiments/build_site.py
python experiments/phase8.py
python experiments/scale9.py
```

- The benchmark center-crops to multiples of 16. All five test sets are evaluated in full. The separate frequency study uses 100 evenly spaced SOTS-Outdoor images in filename order. Use the same input file names to preserve pairing and the CRC32-derived noise seeds.
- The trace exporter reads the official implementation’s FFT intermediates. The packer checks for 1,014 runs, 3,042 masks and 50 interactive conditions. The FFT check also requires Node.js.
- The site builder uses [site.html](site.html) and the generated lab. Edit this template when changing the generated page. The CSS, interaction scripts and diagram in the checkout are also source inputs.
- The paired study checks the reference pixels and deduplicates 25 matches into 24 clean scenes. Its six instrumented replays and the separate 18-run resolution sweep check existing saved images. Recomputing on another numerical backend may affect exact pixel comparisons.
- The inference scripts reuse cached records. Keep results from different checkpoints and dataset revisions in separate working copies.

## Frequency mask study

Use the repository's Python 3.12 environment above. The five-task [official checkpoint](https://drive.google.com/drive/folders/1x2LN4kWkO3S65jJlH-1INUFiYt8KFzPH) is `checkpoints/adair5d.ckpt` (SHA-256 `e5b8ea892b68057f7d20265ac92585286362b0512c755fddd46681364d17dcf9`). The model source is pinned to [ccb8b98](https://github.com/c-yn/AdaIR/blob/ccb8b98e49614e07badd0641e5163fa7635c2f02/net/model.py#L275-L325). The web page works offline without either file.

### Prepare and verify inputs

Skip the download commands if you already have the prepared test sets. The two optional helpers read public research dataset mirrors and keep files locally. Follow the providers' terms. The GoPro helper downloads the test portion of the archive and can resume an interrupted transfer.

```sh
python experiments/fetch_small_pairs.py
python experiments/fetch_full_pairs.py
python experiments/mask_interventions.py --check-inputs
```

| Task | Pairs | Public mirror | Five settings |
| --- | ---: | --- | ---: |
| enhance | 15 | [LOL-v1 eval15](https://huggingface.co/datasets/apeanut/data4LLIE/tree/main/LOLdataset/eval15) | 75 |
| denoise_25 | 68 | [CBSD68 original JPGs](https://github.com/clausmichele/CBSD68-dataset/tree/51a07a95884ac7c8bdd5d1614f9da781adc3c4a0/CBSD68/original) | 340 |
| derain | 100 | [Rain100L](https://huggingface.co/datasets/AaronCIH/PIR/tree/main/Derain) | 500 |
| dehaze | 500 | [SOTS-Outdoor](https://huggingface.co/datasets/desonglll/reside-SOTS) | 2,500 |
| deblur | 1,111 | [GoPro test](https://huggingface.co/datasets/Michael-Li-Hugging/GoPro_data) | 5,555 |
| **Total** | **1,794** | | **8,970** |

[benchmark_pairs.py](benchmark_pairs.py) uses the unique task and ID in [per-image.csv](../per-image.csv). It center-crops RGB images to multiples of 16. For BSD68 it seeds NumPy RandomState with CRC32 of the original JPG filename, adds Gaussian noise with σ = 25 to the crop, clips and casts to uint8. It checks dimensions and input PSNR to 1e−7 dB and fails on missing or duplicate IDs. The gallery is never an input source.

All image-based study commands accept `--source phase2` for already prepared input.png and target.png pairs in results/phase2 or `--root PATH` for an alternate input root. Use one layout throughout a run.

### Reproduce the measurements

```sh
python experiments/fig1_spectra.py
python experiments/mask_audit.py
python experiments/natural_masks.py --device cpu
python experiments/mask_interventions.py --device cuda --score-workers 4
python experiments/verify_mask_study.py
```

1. **Residual spectra.** [fig1_spectra.py](fig1_spectra.py) needs only NumPy and Pillow. It streams full-resolution pairs and computes log magnitude and energy for 160 centered frequency bands. Each point averages per-image measurements. The reported half-energy width is the median of individual 50% crossings. Thumbnails are display examples. The numerical curves use every image.
2. **Gradient and weight checks.** [mask_audit.py](mask_audit.py) sets γ to 0.1 to let gradients reach the attention path on a randomly initialized model. On 128 × 128 patches, 15 tensors had missing gradients (43,098 values) and nine had all-zero gradients (199,596 values). An isolated 384 × 384 feature map retained four bins while the generator still had missing gradients. The separate checkpoint comparison measures consistency with initialization. The statistics cannot establish an individual parameter's training history. The α and β histograms use the original [1,014-run study](../masks.csv) with repeated scenes.
3. **Natural openings.** [natural_masks.py](natural_masks.py) replays the official input interpolation, convolution, global pooling, rate prediction and integer slicing rule. The decoder contributes only its spatial dimensions to this calculation. We checked 855 overlapping stage records from the earlier study, using one matching condition per image. The full benchmark has 5,382 stage records. The script exports [natural-masks.csv](../natural-masks.csv) and its browser summary.
4. **Interventions.** [mask_interventions.py](mask_interventions.py) runs a single input at a time in FP32 using the same PyTorch defaults as [benchmark.py](benchmark.py). The CUDA run uses PyTorch 2.8.0+cu128 on an RTX 4090. CPU scoring workers overlap with inference. Each prediction is clamped, multiplied by 255, rounded and saved in memory as 8-bit RGB before scoring with scikit-image. PSNR and channel-wise SSIM use data_range=255. Each delta compares with that image's own released prediction on the same device. The original RTX 5050 scores are retained separately for cross-checking. Across tasks, the largest absolute difference in mean PSNR was 0.00357 dB or less. Individual differences reached 0.268 dB. Use the same-run reference for every paired comparison.
5. **Verification.** [verify_mask_study.py](verify_mask_study.py) checks the curves, the 5,382 masks, the intervention IDs, the full model's agreement with independently measured masks, paired deltas and both sets of browser summaries. Run `python experiments/test_mask_interventions.py -v` for offline fixture tests. Run `node experiments/check_mask.cjs` after browser setup below to test both languages, the calculator, expandable tables, offline equations and widths from 320 to 1,440 px. It writes screenshots to results/mask-check.

| Setting | Intervention at inference |
| --- | --- |
| released | Unmodified model. A nonempty mask in any block defines the naturally open group. |
| closed | Remove all low-frequency bins. |
| open-1 | Keep the central 2 × 2 bins at all three scales. |
| open-5 | Keep the central 10 × 10 bins at all three scales. |
| bypass | Return η ⊙ X without the attention term. FFT fields are blank because the operation is skipped. |

A changed image has at least one RGB value different from the released run. The table reports separate task means for all images and each nonempty natural group. All settings keep the same weights. Table 7 of the paper reports retrained variants.

### Resume or distribute a run

Re-running the same command validates and reuses completed five-setting records under `results/interventions/`. To check one complete image first, run `python experiments/mask_interventions.py --device cuda --shard 0/15 enhance`. A task or shard run writes only cache files. The following commands show two workers with separate cache directories. Merge their files on a single machine after both finish.

```sh
python experiments/mask_interventions.py --device cuda --shard 0/2 --cache results/a --score-workers 4
python experiments/mask_interventions.py --device cuda --shard 1/2 --cache results/b --score-workers 4
python experiments/mask_interventions.py --merge --cache results/a --cache results/b
```

Incomplete, duplicate or incompatible caches stop publication. Use a fresh cache when changing the checkpoint, source, backend, PyTorch version or manifest. Use `--output PATH` to stage files elsewhere. The optional pinned [F32 GGUF copy](https://huggingface.co/cstr/adair-GGUF) requires `gguf` and is used only if the official checkpoint is absent. Keep pilot measurements separate from a CUDA run.

## Per-image results without GPU inference

Open `index.html#gains` on a local server or open `index.html` directly and choose Results. Each bar counts images in a gain interval (restored minus input). Heights scale to the busiest bin in each row. Select a bar to inspect a matching image, then browse individual scores in ascending order. Switching metrics keeps the same image. Filters dim bins without matches and leave each full test set’s histogram, median and positive count intact.

The release contains 1,794 pairs, including 1,111 GoPro frames. The 25 drops include 22 PSNR decreases and 20 SSIM decreases, with 17 in both groups. Only four drops have image comparisons. Another 25 comparisons come from the demo. All filtering, ordering and statistics use unrounded gains.

The site builder runs [export_scores.py](export_scores.py) after copying both evaluation CSVs. Run this check with the Python standard library.

```sh
python experiments/export_scores.py --check
```

It checks unique task and image IDs, finite scores, per-image differences, task counts, means and counts of images that improved on both metrics. It also verifies that `scores.js` matches the CSVs. Omit `--check` to regenerate the offline script.

## Film and tests without GPU inference

The film uses the checked-in images, gate weights and resolution CSV. Rendering uses Windows Segoe UI and FFmpeg from the Windows imageio-ffmpeg wheel. The preview mode writes stills to `results/phase9` and refreshes the cover. Omit `--proof` to render the full MP4.

```powershell
python -m pip install pillow
python -m pip install --target results/phase9/tools imageio-ffmpeg==0.6.0
python experiments/film9.py --proof
```

Browser checks use Node.js, Playwright, Sharp and Microsoft Edge. The local test opens the checked-in index directly. The two remote tests contact the published site. For `check_site.cjs`, set `BROWSER_PATH` to a Chromium-based browser or use the defaults (Edge on Windows, Playwright Chromium elsewhere). Install the latter with `npx playwright install chromium` if needed. The separate `review9.cjs` script assumes the original Windows Edge path.

```powershell
npm install --no-save --package-lock=false playwright sharp
node experiments/check_site.cjs
node experiments/check_site.cjs --live
node experiments/review9.cjs
```

The original paper, model code, full datasets and weights are external dependencies. The course report and administrative submission files are outside this public repository.
