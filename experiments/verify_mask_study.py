"""Check the published CSV and browser data without loading torch or running inference."""
import csv
import json
from math import isclose, isfinite
import statistics

from benchmark_pairs import ROOT, COUNTS, manifest
from mask_interventions import VARIANTS, STAGES, RADII, signature, summarize


def check(ok, message):
    if not ok:
        raise ValueError(message)


def csv_rows(stem):
    with (ROOT / f"{stem}.csv").open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def data(stem, name):
    text = (ROOT / f"{stem}.js").read_text(encoding="utf-8").strip()
    return json.loads(text.removeprefix(f"const {name}=").removesuffix(";"))


def check_spectra():
    points = csv_rows("spectra")
    series = data("spectra", "SPECTRA")
    check(len(points) == 160 * len(COUNTS) and len(series["t"]) == 160, "Invalid Fig. 1 grid")
    for task, n in COUNTS.items():
        rows = [r for r in points if r["task"] == task]
        item = series["tasks"][task]
        check(item["n"] == n and len(rows) == 160, f"Incomplete spectra for {task}")
        last = -1
        for i, r in enumerate(rows):
            power = float(r["energy_share"])
            logamp = float(r["mean_log_amplitude"])
            check(int(r["n"]) == n and r["source"] == item["source"] and
                  float(r["t"]) == series["t"][i] == (i + 1)/160 and
                  last - 1e-10 <= power <= 1 + 1e-10 and isfinite(logamp) and
                  abs(power - item["energy"][i]) <= 5.001e-6 and
                  abs(logamp - item["curve"][i]) <= 5.001e-5, f"{task}: bad curve at {i}")
            last = power
        check(isclose(last, 1), f"{task}: full band does not retain all power")
        check((ROOT / "spectra" / f"{task}.webp").stat().st_size > 0, f"{task}: missing thumbnail")


def check_natural(refs):
    counts = data("natural-masks", "NATURAL_MASKS")
    all_stages = csv_rows("natural-masks")
    check(len(all_stages) == len(refs) * 3 == counts["meta"]["pairs"] * 3, "Invalid stage count")
    index = {(r["task"], r["id"], int(r["stage"])): r for r in all_stages}
    masks = {}
    for ref in refs:
        key = ref["task"], ref["id"]
        actual = []
        for j in STAGES:
            r = index[(*key, j)]
            h, w = (int(ref[k]) // 2 ** (4 - j) for k in ("height", "width"))
            a, b = float(r["alpha"]), float(r["beta"])
            rh, rw = int((h // 128) * a), int((w // 128) * b)
            bins = 4 * rh * rw
            check(0 <= a <= 1 and 0 <= b <= 1 and
                  [int(r[k]) for k in ("h", "w", "rh", "rw", "bins")] == [h, w, rh, rw, bins],
                  f"{key}: invalid mask at stage {j}")
            actual.append(bins)
        masks[key] = actual
    for task, n in COUNTS.items():
        part = [v for (t, _), v in masks.items() if t == task]
        opened = [sum(x > 0 for x in values) for values in zip(*part)]
        row = dict(task=task, n=n, opened=opened, opened_any=sum(map(any, part)))
        check(row in counts["summary"], f"{task}: natural count mismatch")
    return masks, counts["meta"]


def main():
    refs = manifest()
    check_spectra()
    masks, meta = check_natural(refs)
    report = data("interventions", "INTERVENTIONS")
    info = report["meta"]
    records = csv_rows("interventions")
    check(info.get("complete") and info["pairs"] == len(refs) and
          len(records) == info["rows"] == len(refs)*len(VARIANTS) and
          info["manifest"] == signature(refs) and info["weights_sha256"] == meta["weights_sha256"],
          "Need complete, matching intervention and natural-mask exports")
    by_id = {(r["task"], r["id"], r["variant"]): r for r in records}
    check(len(by_id) == len(records), "Duplicate intervention")
    numeric = []
    for ref in refs:
        key = ref["task"], ref["id"]
        base = by_id[(*key, "released")]
        natural = "open" if any(masks[key]) else "closed"
        for variant in VARIANTS:
            r = by_id[(*key, variant)].copy()
            check(r["natural"] == natural and r["device"] == info["device"] and
                  r["weights"] == info["weights"], f"{key}: wrong reference or run")
            for field in ("psnr_db", "ssim", "delta_db", "delta_ssim", "published_psnr_db", "published_ssim"):
                r[field] = float(r[field])
                check(isfinite(r[field]), f"{key}: invalid {field}")
            r["changed_values"] = int(r["changed_values"])
            check(0 <= r["changed_values"] <= int(r["values"]) == int(ref["height"])*int(ref["width"])*3,
                  f"{key}: invalid RGB count")
            for field, delta in (("psnr_db", "delta_db"), ("ssim", "delta_ssim")):
                check(r["published_" + field] == float(ref["restored_" + field]) and
                      isclose(r[delta], r[field] - float(base[field]), abs_tol=1e-12), f"{key}: bad {delta}")
                if not r["changed_values"]:
                    check(r[delta] == 0, f"{key}: score changed on identical output")
            for j in STAGES:
                bins, share = f"bins{j}", f"energy{j}"
                if variant == "bypass":
                    check(not r[bins] and not r[share], f"{key}: spurious bypass FFT")
                    continue
                r[bins], r[share] = int(r[bins]), float(r[share])
                expected = masks[key][j-1] if variant == "released" else 4 * RADII[variant] ** 2
                check(r[bins] == expected and 0 <= r[share] <= 1, f"{key}: {variant} mask mismatch")
            numeric.append(r)
    expected_summary, expected_groups = [], []
    print("Task         Inputs  Runs    Open by block   Changed on closure   Mean PSNR gap to main")
    for task, n in COUNTS.items():
        part = [r for r in numeric if r["task"] == task]
        for variant in VARIANTS:
            rows = [r for r in part if r["variant"] == variant]
            check(len(rows) == n, f"{task}/{variant}: wrong count")
            expected_summary.append(summarize(rows))
            for group in ("open", "closed"):
                subset = [r for r in rows if r["natural"] == group]
                if subset:
                    expected_groups.append(dict(natural=group, **summarize(subset)))
        base = [r for r in part if r["variant"] == "released"]
        changed = sum(r["changed_values"] > 0 for r in part if r["variant"] == "closed")
        gap = statistics.mean(r["psnr_db"] - r["published_psnr_db"] for r in base)
        print(f"{task:12} {n:6} {len(part):5}    {str(summarize(base)['opened']):16} {changed:6} {gap:+22.6f} dB")
    check(expected_summary == report["summary"] and expected_groups == report["groups"],
          "Browser intervention statistics differ from CSV")
    print(f"Verified {len(refs)} pairs, {len(masks)*3} stage masks and {len(records)} interventions.")


if __name__ == "__main__":
    main()
