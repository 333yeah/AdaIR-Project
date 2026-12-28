"""Stream the exact benchmark pairs for Fig. 1 and the mask interventions.

Only Pillow and NumPy are required. The prepared and phase2 layouts are explicit:
never replace a missing input with an image from the gallery or another layout.
"""
import csv
import math
from pathlib import Path
import zlib

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
COUNTS = dict(enhance=15, denoise_25=68, derain=100, dehaze=500, deblur=1111)
SOURCES = {"prepared": ROOT / "datasets/test", "phase2": ROOT / "results/phase2"}


def manifest(path=ROOT / "per-image.csv"):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    seen = set()
    counts = dict.fromkeys(COUNTS, 0)
    for row in rows:
        task, name = row["task"], row["id"]
        if task not in counts or not name or name in (".", "..") or "/" in name or "\\" in name:
            raise ValueError(f"Invalid benchmark ID {task}/{name}")
        if (task, name) in seen:
            raise ValueError(f"Duplicate benchmark ID {task}/{name}")
        seen.add((task, name))
        counts[task] += 1
        if any(int(row[k]) <= 0 or int(row[k]) % 16 for k in ("height", "width")):
            raise ValueError(f"Invalid benchmark dimensions for {task}/{name}")
        for metric in ("input_psnr_db", "input_ssim", "restored_psnr_db", "restored_ssim"):
            if not math.isfinite(float(row[metric])):
                raise ValueError(f"Invalid {metric} for {task}/{name}")
    if counts != COUNTS:
        raise ValueError(f"Expected {COUNTS} in {path}, found {counts}")
    return rows


def _files(folder):
    images = {}
    for path in folder.glob("*.*"):
        if path.name.startswith(".") or path.suffix.lower() not in (".png", ".jpg", ".jpeg", ".bmp"):
            continue
        if path.stem in images:
            raise ValueError(f"Duplicate image ID: {path} and {images[path.stem]}")
        images[path.stem] = path
    return images


def image_paths(task, source="prepared", root=None, *, shard=(0, 1)):
    """Check IDs first. A worker needs only its assigned subset of a task."""
    if task not in COUNTS or source not in SOURCES:
        raise ValueError(f"Unknown task or layout: {task}, {source}")
    i, n = shard
    if not 0 <= i < n:
        raise ValueError(f"Invalid zero-based shard {i}/{n}")
    base = Path(root) if root is not None else SOURCES[source]
    rows = [row for row in manifest() if row["task"] == task]
    names = {r["id"] for r in rows}
    noisy = task == "denoise_25"
    if source == "phase2":
        folder = base / task
        inputs = {d.name: d / "input.png" for d in folder.glob("*") if d.is_dir() and not d.name.startswith(".")}
        targets = {key: p.parent / "target.png" for key, p in inputs.items()}
    else:
        folder = base / ("denoise" if noisy else task)
        targets = _files(folder / "target")
        inputs = targets if noisy else _files(folder / "input")
    extra = sorted((inputs.keys() | targets.keys()) - names)
    if extra:
        raise ValueError(f"{folder}: {len(extra)} IDs absent from per-image.csv, including {extra[:3]}")
    paths, missing = [], []
    for row in rows[i::n]:
        key = row["id"]
        inp, gt = inputs.get(key), targets.get(key)
        if not inp or not inp.is_file():
            missing.append(f"{key}/{'target' if noisy and source == 'prepared' else 'input'}")
        elif not gt or not gt.is_file():
            missing.append(f"{key}/target")
        elif source == "prepared" and gt.suffix.lower() not in ((".jpg", ".jpeg") if noisy else (".png",)):
            raise ValueError(f"Unexpected target format for {task}: {gt}")
        else:
            paths.append((row, inp, gt))
    if missing:
        raise FileNotFoundError(f"{folder}: missing {len(missing)} {source} pairs, including {missing[:3]}")
    return paths


def read(path, crop=True):
    with Image.open(path) as img:
        a = np.array(img.convert("RGB"))
    if crop:
        h, w = a.shape[:2]
        y, x = h % 16 // 2, w % 16 // 2
        a = a[y:y + h // 16 * 16, x:x + w // 16 * 16]
    return a


def load_pair(row, inp, target, source):
    """Apply benchmark.py's center crop and CBSD68 noise, never twice."""
    gt = read(target, crop=source == "prepared")
    if source == "prepared" and row["task"] == "denoise_25":
        noise = np.random.RandomState(zlib.crc32(inp.name.encode())).randn(*gt.shape)
        src = np.clip(gt + 25 * noise, 0, 255).astype(np.uint8)
    else:
        src = read(inp, crop=source == "prepared")
    expected = (int(row["height"]), int(row["width"]), 3)
    if gt.shape != expected or src.shape != expected:
        raise ValueError(f"{inp}: expected {expected}, found {src.shape} and {gt.shape}")
    mse = np.square(np.subtract(gt, src, dtype=np.float64)).mean()
    psnr = 10 * math.log10(255 ** 2 / mse) if mse else math.inf
    if abs(psnr - float(row["input_psnr_db"])) > 1e-7:
        raise ValueError(f"{inp}: input PSNR {psnr} differs from per-image.csv ({row['input_psnr_db']})")
    return src, gt


def pairs(task, source="prepared", root=None, *, shard=(0, 1)):
    for row, inp, target in image_paths(task, source, root, shard=shard):
        src, gt = load_pair(row, inp, target, source)
        yield row["id"], src, gt
