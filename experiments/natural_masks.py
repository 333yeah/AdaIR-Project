"""Measure the released mask generator at all three scales, independent of restoration.

At ccb8b98 FreModule.forward uses the decoder tensor only for its H and W
until the FFT split. Reuse the checkpoint's conv1 and rate_conv modules on
the actual resized RGB input. No decoder predictions or PSNR deltas are
inferred from these mask measurements.
"""
import argparse
import csv
import io
import json
from pathlib import Path

import torch
import torch.nn.functional as F

from benchmark_pairs import ROOT, COUNTS, SOURCES, image_paths, load_pair
from mask_interventions import write_atomic
from weights import checkpoint, load


@torch.inference_mode()
def measure(net, src, device):
    x = torch.from_numpy(src.copy()).permute(2, 0, 1).contiguous()[None].to(device).float() / 255
    for stage, stride in enumerate((8, 4, 2), 1):
        block = getattr(net, f"fre{stage}")
        h, w = x.shape[-2] // stride, x.shape[-1] // stride
        projected = block.conv1(F.interpolate(x, (h, w), mode="bilinear"))
        factors = block.rate_conv(F.adaptive_avg_pool2d(projected, 1)).sigmoid()
        alpha, beta = factors.flatten()
        if not torch.isfinite(factors).all():
            raise ValueError("Nonfinite mask factors")
        rh, rw = int((h // 128 * alpha).int()), int((w // 128 * beta).int())
        yield dict(stage=stage, h=h, w=w, alpha=float(alpha), beta=float(beta),
                   rh=rh, rw=rw, bins=4 * rh * rw)
        del projected


def compare_traces(rows):
    # Only the original condition for each benchmark, excluding all sweeps.
    with (ROOT / "masks.csv").open(encoding="utf-8-sig", newline="") as f:
        traces = {(r["scene"], int(r["stage"])): r for r in csv.DictReader(f)}
    count, gap = 0, 0.0
    for row in rows:
        suffix = 25 if row["task"] == "denoise_25" else 0
        key = (f"{row['task']}-{row['id']}-{suffix}", row["stage"])
        if key not in traces:
            continue
        ref = traces[key]
        if any(int(ref[k]) != row[k] for k in ("h", "w", "rh", "rw", "bins")):
            raise ValueError(f"Mask disagrees with the saved trace for {key}")
        gap = max(gap, *(abs(row[k] - float(ref[k])) for k in ("alpha", "beta")))
        count += 1
    if count != 3 * (15 + 68 + 100 + 100 + 2) or gap > 1e-5:
        raise ValueError(f"Unexpected trace overlap or factor error: {count}, {gap}")
    return dict(matched_stage_records=count, max_factor_gap=gap)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", choices=SOURCES, default="prepared")
    parser.add_argument("--root", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT)
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    parser.add_argument("--threads", type=int, default=4)
    args = parser.parse_args()
    jobs = {t: image_paths(t, args.source, args.root) for t in COUNTS}
    torch.set_num_threads(args.threads)
    net, weights = load(args.device)
    rows, summary = [], []
    for task, paths in jobs.items():
        counts, any_count = [0, 0, 0], 0
        for i, (ref, inp, target) in enumerate(paths, 1):
            src, _ = load_pair(ref, inp, target, args.source)
            stages = list(measure(net, src, args.device))
            for j, stage in enumerate(stages):
                counts[j] += int(stage["bins"] > 0)
                rows.append(dict(task=task, id=ref["id"], **stage))
            any_count += int(any(stage["bins"] for stage in stages))
            if i % 100 == 0:
                print(task, i, "/", len(paths), flush=True)
        summary.append(dict(task=task, n=len(paths), opened=counts, opened_any=any_count))
        print(summary[-1], flush=True)
    meta = dict(weights=weights, weights_sha256=checkpoint()[1], device=args.device,
                torch=str(torch.__version__), precision="FP32", pairs=sum(COUNTS.values()),
                **compare_traces(rows))
    print(meta)
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    data = json.dumps(dict(meta=meta, summary=summary), separators=(",", ":"), allow_nan=False)
    write_atomic(args.output / "natural-masks.csv", buf.getvalue())
    write_atomic(args.output / "natural-masks.js", f"const NATURAL_MASKS={data};\n")


if __name__ == "__main__":
    main()
