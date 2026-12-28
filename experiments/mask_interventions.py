"""Inference-only mask interventions. See --help for resumable worker and merge commands.

Each cache entry contains all five predictions for one input, measured on the same
device. Publication requires every ID in per-image.csv and one consistent run.
"""
import argparse
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
import csv
from hashlib import sha256
import io
import json
import math
from pathlib import Path
import statistics
import sys
from tempfile import NamedTemporaryFile
import time

from benchmark_pairs import ROOT, COUNTS, SOURCES, manifest, image_paths, load_pair


VARIANTS = ("released", "closed", "open-1", "open-5", "bypass")
RADII = {"closed": 0, "open-1": 1, "open-5": 5}
STAGES = (1, 2, 3)
CACHE = ROOT / "results/interventions"


def predict(net, device, variant, src):
    """Read the unmodified released FFT or temporarily override a specific operation."""
    from weights import torch, FreModule

    stats = []
    original_fft, original_forward = FreModule.fft, FreModule.forward
    previous = sys.getprofile()

    def note(block, mask, low, high):
        stage = len(stats) + 1
        if block is not getattr(net, f"fre{stage}"):
            raise ValueError(f"Unexpected call order at AFLB {stage}")
        power = low.abs().square().sum()
        share = power / (power + high.abs().square().sum())
        stats.append((int(mask[0, 0].sum()), float(share)))

    def watch(frame, event, arg):
        if event == "return" and arg is not None and frame.f_code is original_fft.__code__:
            d = frame.f_locals
            note(d["self"], d["mask"], d["fft_low"], d["fft_high"])

    def fixed_fft(self, x, n=128):
        x = self.conv1(x)
        h, w = x.shape[-2:]
        r = RADII[variant]
        mask = torch.zeros_like(x)
        mask[:, :, h//2-r:h//2+r, w//2-r:w//2+r] = 1
        f = self.shift(torch.fft.fft2(x, norm="forward", dim=(-2, -1)))
        high, low = f * (1-mask), f * mask
        note(self, mask, low, high)

        def inverse(band):
            return torch.fft.ifft2(self.unshift(band), norm="forward", dim=(-2, -1)).abs()
        return inverse(high), inverse(low)

    with torch.inference_mode():
        x = torch.from_numpy(src.copy()).permute(2, 0, 1).contiguous()[None].to(device).float() / 255
        try:
            if variant == "released":
                sys.setprofile(watch)
            elif variant == "bypass":
                FreModule.forward = lambda self, x, y: y * self.para2
            else:
                FreModule.fft = fixed_fft
            y = net(x)
        finally:
            sys.setprofile(previous)
            FreModule.fft, FreModule.forward = original_fft, original_forward
        if len(stats) != (0 if variant == "bypass" else 3) or not torch.isfinite(y).all():
            raise ValueError(f"Missing mask measurements or nonfinite output for {variant}")
        out = y[0].clamp(0, 1).mul(255).round().byte().permute(1, 2, 0).cpu().numpy()
        return out, stats


def score(predictions, gt):
    from skimage import metrics

    rows = []
    for v, (out, stats) in zip(VARIANTS, predictions, strict=True):
        if v == "released":
            base = out
        row = dict(variant=v, changed_values=int((out != base).sum()),
                   psnr_db=float(metrics.peak_signal_noise_ratio(gt, out, data_range=255)),
                   ssim=float(metrics.structural_similarity(gt, out, channel_axis=-1, data_range=255)))
        for j, (bins, energy) in enumerate(stats, 1):
            row[f"bins{j}"], row[f"energy{j}"] = bins, energy
        rows.append(row)
    return rows


def signature(rows):
    return sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()


def validate(record, ref, meta):
    """Reject mixed checkpoints, stale IDs, empty measurements or broken variant sets."""
    task, key = ref["task"], ref["id"]
    tag = f"{task}/{key}"
    if record["meta"] != meta or (record["task"], record["id"]) != (task, key):
        raise ValueError(f"{tag}: cache identity mismatch. Use a separate --cache for each run.")
    if not math.isfinite(record["seconds"]) or record["seconds"] < 0:
        raise ValueError(f"{tag}: invalid elapsed time")
    rows = record["rows"]
    if [r["variant"] for r in rows] != list(VARIANTS):
        raise ValueError(f"{tag}: expected one row each for {VARIANTS} in that order")
    size = int(ref["width"]) * int(ref["height"]) * 3
    for r in rows:
        v, count = r["variant"], r["changed_values"]
        if type(count) is not int or not 0 <= count <= size or (v == "released" and count):
            raise ValueError(f"{tag}: invalid change count in {v}")
        if not math.isfinite(r["psnr_db"]) or r["psnr_db"] < 0 or not -1 <= r["ssim"] <= 1:
            raise ValueError(f"{tag}: invalid scores in {v}")
        if count == 0 and any(r[k] != rows[0][k] for k in ("psnr_db", "ssim")):
            raise ValueError(f"{tag}: scores differ for identical RGB output in {v}")
        for j in STAGES:
            bins, energy = r.get(f"bins{j}"), r.get(f"energy{j}")
            if v == "bypass":
                if bins is not None or energy is not None:
                    raise ValueError(f"{tag}: bypass does not run FFT")
                continue
            if (type(bins) is not int or bins < 0 or bins % 4 or energy is None or
                    not 0 <= energy <= 1 or (not bins and energy != 0)):
                raise ValueError(f"{tag}: invalid mask in {v} at stage {j}")
            if v in RADII and bins != 4 * RADII[v] ** 2:
                raise ValueError(f"{tag}: unexpected band size in {v} at stage {j}")
            if v == "released":
                # In ccb8b98 channels are sliced with integer radii, before
                # upsampling. Neither radius can exceed feature_size // 128.
                stride = 128 * (2 ** (4-j))
                h, w = int(ref["height"]) // stride, int(ref["width"]) // stride
                if bins > 4 * h * w:
                    raise ValueError(f"{tag}: impossible released mask at stage {j}")


def as_rows(record, ref):
    """Compute paired differences and group membership from this image's reference."""
    meta = record["meta"]
    base = record["rows"][0]
    natural = "open" if any(base[f"bins{j}"] for j in STAGES) else "closed"
    for r in record["rows"]:
        yield dict(task=ref["task"], id=ref["id"], natural=natural, source=meta["source"],
                   device=meta["device"], weights=meta["weights"], **r,
                   values=int(ref["width"]) * int(ref["height"]) * 3,
                   delta_db=r["psnr_db"] - base["psnr_db"], delta_ssim=r["ssim"] - base["ssim"],
                   published_psnr_db=float(ref["restored_psnr_db"]),
                   published_ssim=float(ref["restored_ssim"]))


def summarize(rows):
    """Aggregate exactly one task, variant and optional natural-mask group."""
    v = rows[0]["variant"]
    def avg(key):
        return statistics.mean(r[key] for r in rows)
    def gap(key):
        return max(abs(r[key] - r["published_" + key]) for r in rows) if v == "released" else None
    changed = sum(r["changed_values"] > 0 for r in rows)
    if v == "bypass":
        opened = energy = [None] * 3
        any_open = None
    else:
        opened = [sum(r[f"bins{j}"] > 0 for r in rows) for j in STAGES]
        energy = [avg(f"energy{j}") for j in STAGES]
        any_open = sum(any(r[f"bins{j}"] for j in STAGES) for r in rows)
    return dict(task=rows[0]["task"], variant=v, n=len(rows), source=rows[0]["source"],
                changed=changed, unchanged=len(rows)-changed, opened=opened, opened_any=any_open,
                energy=energy, psnr_db=avg("psnr_db"), ssim=avg("ssim"),
                delta_db=avg("delta_db"), delta_ssim=avg("delta_ssim"),
                worst_db=min(r["delta_db"] for r in rows), best_db=max(r["delta_db"] for r in rows),
                psnr_up=sum(r["delta_db"] > 0 for r in rows), psnr_down=sum(r["delta_db"] < 0 for r in rows),
                ssim_up=sum(r["delta_ssim"] > 0 for r in rows), ssim_down=sum(r["delta_ssim"] < 0 for r in rows),
                max_gap_to_published=gap("psnr_db"), max_ssim_gap_to_published=gap("ssim"))


def aggregate(records, refs):
    meta, rows, seconds = None, [], 0.0
    for ref, record in zip(refs, records, strict=True):
        if meta is None:
            meta = record["meta"]
            if (meta["schema"] != 1 or meta["manifest"] != signature(refs) or
                    meta["source"] not in SOURCES or meta["precision"] != "FP32" or
                    len(meta["weights_sha256"]) != 64):
                raise ValueError("Incompatible cache or benchmark")
        validate(record, ref, meta)
        seconds += record["seconds"]
        rows.extend(as_rows(record, ref))
    summary, groups = [], []
    for task, n in COUNTS.items():
        for v in VARIANTS:
            part = [r for r in rows if r["task"] == task and r["variant"] == v]
            if len(part) != n or len({r["id"] for r in part}) != n:
                raise ValueError(f"{task}/{v}: expected {n} unique IDs")
            summary.append(summarize(part))
            for state in ("open", "closed"):
                subset = [r for r in part if r["natural"] == state]
                if subset:
                    groups.append(dict(natural=state, **summarize(subset)))
    info = dict(meta, pairs=len(refs), rows=len(rows), seconds=round(seconds), complete=True)
    return rows, dict(meta=info, summary=summary, groups=groups)


def write_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf-8", newline="", delete=False) as f:
        f.write(text)
    Path(f.name).replace(path)


def cached(caches, refs):
    index = {}
    for cache in caches:
        for p in cache.glob("*/*.json"):
            key = (p.parent.name, p.stem)
            if key in index:
                raise ValueError(f"Duplicate cache entry: {p} and {index[key]}")
            index[key] = p
    keys = [(r["task"], r["id"]) for r in refs]
    missing, extra = set(keys)-index.keys(), index.keys()-set(keys)
    if missing or extra:
        raise ValueError(f"Incomplete cache: missing {len(missing)} {sorted(missing)[:3]}, "
                         f"unexpected {len(extra)} {sorted(extra)[:3]}. Nothing published.")
    for key in keys:
        yield json.loads(index[key].read_text(encoding="utf-8"))


def publish(caches, out):
    refs = manifest()
    rows, data = aggregate(cached(caches, refs), refs)
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    js = "const INTERVENTIONS=" + json.dumps(data, allow_nan=False, separators=(",", ":")) + ";\n"
    write_atomic(out / "interventions.csv", buf.getvalue())
    write_atomic(out / "interventions.js", js)
    for r in data["summary"]:
        print(f"{r['task']:11} {r['variant']:8} changed {r['changed']}/{r['n']}  "
              f"open {r['opened']}  PSNR {r['psnr_db']:.4f} ({r['delta_db']:+.4f})  "
              f"SSIM {r['ssim']:.6f} ({r['delta_ssim']:+.6f})")
    print(data["meta"])


def run_worker(args, paths):
    from weights import checkpoint, load, torch
    if args.device == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA is unavailable. Select --device cpu or mps explicitly for another backend.")
    torch.set_num_threads(6)
    net, weights = load(args.device)
    meta = dict(schema=1, manifest=signature(manifest()), source=args.source, device=args.device,
                weights=weights, weights_sha256=checkpoint()[1], precision="FP32", torch=str(torch.__version__))

    def finish(i, ref, dest, start, predictions, gt):
        task, key = ref["task"], ref["id"]
        rows = score(predictions, gt)
        record = dict(meta=meta, task=task, id=key, rows=rows, seconds=time.perf_counter()-start)
        validate(record, ref, meta)
        write_atomic(dest, json.dumps(record, allow_nan=False))
        print(i, "/", len(paths), task, key, f"{record['seconds']:.2f}s",
              " ".join(f"{r['variant']} {r['psnr_db']:.3f}" for r in rows), flush=True)

    pending = deque()
    workers = args.score_workers
    with ThreadPoolExecutor(max_workers=workers) if workers else nullcontext() as pool:
        for i, (ref, inp, gt_path) in enumerate(paths, 1):
            dest = args.cache[0] / ref["task"] / (ref["id"] + ".json")
            if dest.is_file():
                validate(json.loads(dest.read_text(encoding="utf-8")), ref, meta)
                continue
            # At most N images scoring plus one in flight. Only the main thread
            # runs the model, including its temporary FFT overrides.
            if len(pending) == workers + 1:
                pending.popleft().result()
            src, gt = load_pair(ref, inp, gt_path, args.source)
            start = time.perf_counter()
            predictions = (predict(net, args.device, v, src) for v in VARIANTS)
            if pool is None:
                finish(i, ref, dest, start, predictions, gt)
            else:
                pending.append(pool.submit(finish, i, ref, dest, start, list(predictions), gt))
        while pending:
            pending.popleft().result()


def shard(value):
    try:
        i, n = map(int, value.split("/"))
        if 0 <= i < n:
            return i, n
    except ValueError:
        pass
    raise argparse.ArgumentTypeError("Expected a zero-based shard such as 0/4")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tasks", nargs="*", metavar="TASK", help=f"Default: all tasks {list(COUNTS)}")
    parser.add_argument("--source", choices=SOURCES, default="prepared")
    parser.add_argument("--root", type=Path, help="Override datasets/test or results/phase2")
    parser.add_argument("--device", choices=("cuda", "mps", "cpu"), default="cuda")
    parser.add_argument("--score-workers", type=int, default=0, metavar="N",
                        help="Overlap CPU scoring of up to N images with serial inference (default 0)")
    parser.add_argument("--shard", type=shard, default=(0, 1), help="Zero-based I/N within each task")
    parser.add_argument("--cache", type=Path, action="append",
                        help="Worker cache directory. Repeat with --merge for different workers.")
    parser.add_argument("--output", type=Path, default=ROOT, help="Destination for complete CSV and JS")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--merge", action="store_true", help="Validate and publish all caches without inference")
    group.add_argument("--check-inputs", action="store_true", help="Verify IDs, dimensions and input PSNR only")
    args = parser.parse_args()
    if args.score_workers < 0:
        parser.error("--score-workers must be nonnegative")
    args.cache = args.cache or [CACHE]
    if args.merge:
        if args.tasks or args.shard != (0, 1):
            parser.error("--merge always requires the full manifest")
        publish(args.cache, args.output)
        return
    if len(args.cache) != 1 or set(args.tasks) - COUNTS.keys() or len(set(args.tasks)) != len(args.tasks):
        parser.error("Each worker needs one --cache and unique, known task names.")
    paths = []
    for task in args.tasks or COUNTS:
        paths.extend(image_paths(task, args.source, args.root, shard=args.shard))
    if not paths:
        parser.error("The selected shard contains no images.")
    if args.check_inputs:
        for ref, inp, gt in paths:
            load_pair(ref, inp, gt, args.source)
        print(f"Verified {len(paths)} benchmark pairs from {args.source}.")
        return
    run_worker(args, paths)
    if args.shard == (0, 1) and not args.tasks:
        publish(args.cache, args.output)
    else:
        print(f"Verified {len(paths)} five-variant records in {args.cache[0]}. Use --merge after all workers finish.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, ImportError) as error:
        raise SystemExit(str(error)) from error
