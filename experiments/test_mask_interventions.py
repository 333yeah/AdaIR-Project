"""Offline contract tests. All synthetic measurements stay in memory or temporary folders."""
from contextlib import redirect_stdout
from copy import deepcopy
import csv
import io
import json
from pathlib import Path
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zlib

import numpy as np
from PIL import Image

import benchmark_pairs as pairs
import mask_interventions as study


class InputTests(unittest.TestCase):
    def test_manifest(self):
        rows = pairs.manifest()
        self.assertEqual(len(rows), 1794)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bad.csv"
            with path.open("w", newline="") as f:
                w = csv.DictWriter(f, fieldnames=rows[0])
                w.writeheader()
                w.writerows([rows[1], *rows[1:]])
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                pairs.manifest(path)

    def test_missing_images_do_not_fall_back(self):
        with tempfile.TemporaryDirectory() as tmp:
            for source in pairs.SOURCES:
                with self.assertRaisesRegex(FileNotFoundError, "missing 1111"):
                    list(pairs.pairs("deblur", source, tmp))

    def test_bsd_crop_seed_and_phase2(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            path = base / "denoise/target/123.jpg"
            path.parent.mkdir(parents=True)
            pixels = np.random.RandomState(2).randint(0, 256, (35, 21, 3), dtype=np.uint8)
            Image.fromarray(pixels).save(path)
            with Image.open(path) as im:
                gt = np.array(im)[1:33, 2:18]
            rng = np.random.RandomState(zlib.crc32(b"123.jpg"))
            noisy = np.clip(gt + rng.randn(*gt.shape) * 25, 0, 255).astype(np.uint8)
            mse = np.mean((noisy.astype(float)-gt)**2)
            ref = dict(id="123", task="denoise_25", height="32", width="16",
                       input_psnr_db=str(10*np.log10(255**2/mse)))
            folder = base / "denoise_25/123"
            folder.mkdir(parents=True)
            Image.fromarray(noisy).save(folder / "input.png")
            Image.fromarray(gt).save(folder / "target.png")
            with patch.object(pairs, "manifest", return_value=[ref]):
                for source in pairs.SOURCES:
                    key, src, target = next(pairs.pairs("denoise_25", source, base))
                    self.assertEqual(key, "123")
                    np.testing.assert_array_equal(src, noisy)
                    np.testing.assert_array_equal(target, gt)
                ref["input_psnr_db"] = "1.0"
                with self.assertRaisesRegex(ValueError, "PSNR"):
                    next(pairs.pairs("denoise_25", "prepared", base))

    def test_shard_only_needs_assigned_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ids = [r["id"] for r in pairs.manifest() if r["task"] == "dehaze"]
            for key in ids[1::4]:
                d = root / "dehaze" / key
                d.mkdir(parents=True)
                for file in ("input.png", "target.png"):
                    (d/file).touch()
            subset = pairs.image_paths("dehaze", "phase2", root, shard=study.shard("1/4"))
            self.assertEqual([r["id"] for r, _, _ in subset], ids[1::4])
            with self.assertRaises(FileNotFoundError):
                pairs.image_paths("dehaze", "phase2", root)


def fixture(ref, meta, opened=False):
    rows = []
    for v in study.VARIANTS:
        changed = v != "released" and (v != "closed" or opened)
        row = dict(variant=v, psnr_db=30.0 - 0.25 * changed, ssim=0.9 - 0.001 * changed,
                   changed_values=int(changed))
        if v != "bypass":
            for j in study.STAGES:
                n = 4 * (study.RADII[v] ** 2 if v in study.RADII else int(opened and j == 3))
                row[f"bins{j}"] = n
                row[f"energy{j}"] = 0.5 if n else 0.0
        rows.append(row)
    return dict(meta=meta, task=ref["task"], id=ref["id"], rows=rows, seconds=1.0)


def metadata(refs):
    return dict(schema=1, manifest=study.signature(refs), source="prepared", precision="FP32",
                device="cpu", torch="test", weights="fixture", weights_sha256="0"*64)


class AggregationTests(unittest.TestCase):
    def test_background_scoring_matches_serial_and_reuses_cache(self):
        refs = pairs.manifest()[:6]
        paths = [(ref, None, None) for ref in refs]
        weights = SimpleNamespace(checkpoint=lambda: (None, "0"*64), load=lambda _: (None, "fixture"),
                                  torch=SimpleNamespace(set_num_threads=lambda n: None, __version__="test"))
        metrics = SimpleNamespace(peak_signal_noise_ratio=lambda *a, **kw: 30.0,
                                  structural_similarity=lambda *a, **kw: 0.9)
        modules = {"weights": weights, "skimage": SimpleNamespace(metrics=metrics)}
        calls = []

        def predict(net, device, variant, src):
            self.assertIs(threading.current_thread(), threading.main_thread())
            calls.append((src, variant))
            bins = 4 * study.RADII.get(variant, 0)**2
            stats = [] if variant == "bypass" else [(bins, 0.5 if bins else 0.0)] * 3
            return np.array([src, variant]), stats

        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()), \
                patch.dict("sys.modules", modules), patch.object(study, "predict", predict), \
                patch.object(study, "load_pair", lambda ref, *_: (ref["id"], None)):
            results = []
            for n in (0, 2):
                args = SimpleNamespace(device="cpu", source="prepared", cache=[Path(tmp)/str(n)], score_workers=n)
                calls.clear()
                study.run_worker(args, paths)
                self.assertEqual(calls, [(r["id"], v) for r in refs for v in study.VARIANTS])
                records = list(study.cached(args.cache, refs))
                for record in records:
                    record.pop("seconds")
                results.append(records)
                calls.clear()
                args.score_workers = 2-n
                study.run_worker(args, paths)
                self.assertFalse(calls)
            self.assertEqual(*results)

    def test_full_shape_and_natural_subgroups(self):
        refs = pairs.manifest()
        meta = metadata(refs)
        # Artificial open/closed cases verify the grouping; no model runs here.
        records = (fixture(r, meta, r["task"] == "deblur" and i % 2 == 0)
                   for i, r in enumerate(refs))
        rows, data = study.aggregate(records, refs)
        self.assertEqual(len({(r["task"], r["id"], r["variant"]) for r in rows}), 8970)
        self.assertEqual(len(data["summary"]), 25)
        for s in data["summary"]:
            self.assertEqual(s["n"], pairs.COUNTS[s["task"]])
            if s["variant"] == "bypass":
                self.assertEqual(s["opened"], [None, None, None])
                self.assertIsNone(s["opened_any"])
        groups = {r["natural"]: r for r in data["groups"]
                  if r["task"] == "deblur" and r["variant"] == "closed"}
        self.assertEqual(groups["closed"]["changed"], 0)
        self.assertEqual(groups["open"]["changed"], groups["open"]["n"])
        self.assertEqual(groups["open"]["psnr_down"], groups["open"]["n"])
        self.assertAlmostEqual(groups["open"]["delta_ssim"], -0.001)
        self.assertAlmostEqual(groups["open"]["delta_db"], -0.25)
        self.assertEqual(groups["open"]["n"] + groups["closed"]["n"], 1111)

    def test_bad_cache(self):
        ref = pairs.manifest()[0]
        meta = metadata([ref])
        good = fixture(ref, meta)
        for tweak in (
            lambda r: r["rows"].pop(),
            lambda r: r.update(id="wrong"),
            lambda r: r["meta"].update(weights="different"),
            lambda r: r["rows"][0].update(changed_values=1),
            lambda r: r["rows"][2].update(bins2=0),
            lambda r: r["rows"][3].update(psnr_db=float("nan")),
            lambda r: r["rows"][4].update(bins1=0),
        ):
            broken = deepcopy(good)
            tweak(broken)
            with self.assertRaises(ValueError):
                study.validate(broken, ref, meta)
        study.validate(good, ref, meta)

    def test_merge_and_no_partial_publication(self):
        rows = pairs.manifest()
        refs = [rows[0], rows[-1]]
        meta = metadata(refs)
        with tempfile.TemporaryDirectory() as tmp, patch.object(study, "manifest", return_value=refs), \
                patch.object(study, "COUNTS", dict(enhance=1, deblur=1)), redirect_stdout(io.StringIO()):
            base = Path(tmp)
            caches = [base / "a", base / "b"]
            out = base / "out"
            out.mkdir()
            js = out / "interventions.js"
            js.write_text("untouched")
            for cache, ref in zip(caches, refs):
                path = cache / ref["task"] / (ref["id"] + ".json")
                study.write_atomic(path, json.dumps(fixture(ref, meta)))
            with self.assertRaisesRegex(ValueError, "missing"):
                study.publish(caches[:1], out)
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                study.publish(caches + caches, out)
            self.assertEqual(js.read_text(), "untouched")
            study.publish(caches, out)
            data = json.loads(js.read_text().strip().removeprefix("const INTERVENTIONS=").removesuffix(";"))
            self.assertEqual(data["meta"]["rows"], 10)
            with (out / "interventions.csv").open(newline="") as f:
                exported = list(csv.DictReader(f))
            self.assertEqual(len(exported), 10)
            self.assertEqual(exported[-1]["bins3"], "")
            self.assertEqual(exported[-1]["natural"], "closed")


if __name__ == "__main__":
    unittest.main()
