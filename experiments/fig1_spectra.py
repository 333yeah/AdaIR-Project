"""Recompute Fig. 1 from all benchmark pairs. No model or GPU is needed.

For residual r = (clean - degraded)/255, use the unnormalized, centered 2-D
DFT per RGB channel. At width t measure the mean log magnitude and share of
power in a centered rectangle of side fractions t. Never resize for scoring.
Report the median of the per-image first crossings of 50% power.
"""
import argparse
import csv
import json
from pathlib import Path
import statistics
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from benchmark_pairs import ROOT, COUNTS, SOURCES, image_paths, load_pair

PICKS = json.loads((ROOT / "experiments/inputs/selection.json").read_text(encoding="utf-8"))
STEPS = 160
T = np.arange(1, STEPS + 1) / STEPS


def profile(src, gt):
    residual = np.subtract(gt, src, dtype=np.float64) / 255
    amplitude = np.abs(np.fft.fftshift(np.fft.fft2(residual, axes=(0, 1)), axes=(0, 1)))
    logamp = np.log(np.maximum(amplitude, 1e-8)).mean(2)
    power = (amplitude ** 2).sum(2)
    h, w = power.shape
    a, b = [np.maximum(1, np.rint(T * n / 2).astype(int)) for n in (h, w)]
    y0, y1, x0, x1 = h // 2 - a, h // 2 + a, w // 2 - b, w // 2 + b

    def bands(values):
        sums = np.pad(values.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        return sums[y1, x1] - sums[y0, x1] - sums[y1, x0] + sums[y0, x0]

    energy = bands(power)
    if energy[-1] <= 0 or not np.isfinite(energy).all():
        raise ValueError("Residual has zero or invalid power")
    return bands(logamp) / (4 * a * b), energy / energy[-1], logamp


def thumbnail(path, logamp):
    lo, hi = np.percentile(logamp, [1, 99.9])
    v = np.clip((logamp - lo) / max(hi - lo, 1e-12), 0, 1)
    im = Image.fromarray(np.uint8(v * 255)).resize((320, 320), Image.Resampling.BILINEAR)
    colors = ([4, 18, 0, 128, 236], [12, 58, 140, 232, 255], [20, 92, 132, 206, 248])
    palette = np.stack([np.interp(np.arange(256), [0, 70, 140, 200, 255], c) for c in colors], 1)
    Image.fromarray(palette[np.array(im)].astype(np.uint8)).save(path, quality=88)


def measure(task, paths, source, folder):
    curves, energies, half = [], [], []
    example = PICKS[task][0]
    for i, (row, inp, target) in enumerate(paths, 1):
        src, gt = load_pair(row, inp, target, source)
        curve, energy, logamp = profile(src, gt)
        curves.append(curve)
        energies.append(energy)
        half.append(float(T[np.flatnonzero(energy >= 0.5)[0]]))
        if row["id"] == example:
            thumbnail(folder / f"{task}.webp", logamp)
        if i % 100 == 0 or i == len(paths):
            print(f"{task} {i}/{len(paths)}", flush=True)
    if len(half) != COUNTS[task] or not (folder / f"{task}.webp").exists():
        raise ValueError(f"Incomplete set or missing thumbnail example for {task}")
    c, e = np.mean(curves, 0), np.mean(energies, 0)
    item = dict(source="benchmark" if source == "phase2" else "test set", n=len(half),
                example=example, curve=c.round(4).tolist(), energy=e.round(5).tolist(),
                half_energy=statistics.median(half))
    print(f"Median half-energy width: {item['half_energy']:.5f}H", flush=True)
    return item, [(task, item["source"], len(half), *values) for values in zip(T, c, e)]


def generate(source, root, output):
    # Fail early on ID/count errors and stage all output before replacing any file.
    jobs = {task: image_paths(task, source, root) for task in COUNTS}
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output) as directory:
        folder = Path(directory)
        tasks, rows = {}, []
        for task, paths in jobs.items():
            tasks[task], part = measure(task, paths, source, folder)
            rows.extend(part)
        noise = tasks["denoise_25"]["curve"]
        for task, item in tasks.items():
            if task != "denoise_25":
                item["crosses_noise"] = next((float(t) for t, y, ref in zip(T, item["curve"], noise)
                                              if y < ref), None)
        with (folder / "spectra.csv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(["task", "source", "n", "t", "mean_log_amplitude", "energy_share"])
            writer.writerows(rows)
        data = json.dumps(dict(t=T.tolist(), tasks=tasks), separators=(",", ":"), allow_nan=False)
        (folder / "spectra.js").write_text(f"const SPECTRA={data};\n", encoding="utf-8")
        (output / "spectra").mkdir(exist_ok=True)
        for path in folder.glob("*.webp"):
            path.replace(output / "spectra" / path.name)
        for name in ("spectra.csv", "spectra.js"):
            (folder / name).replace(output / name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", choices=SOURCES, default="prepared")
    parser.add_argument("--root", type=Path, help="Override the input directory for --source")
    parser.add_argument("--output", type=Path, default=ROOT)
    args = parser.parse_args()
    generate(args.source, args.root, args.output)
