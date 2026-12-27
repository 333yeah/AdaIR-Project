"""Optional test-set fetcher. Follow each dataset provider's terms of use.

Run python experiments/fetch_full_pairs.py [dehaze deblur]. Only the GoPro
test portion of the ZIP is downloaded. Repeat to resume interrupted transfers.
Existing images are preserved. Every pair is checked against per-image.csv.
"""
import argparse
import hashlib
import os
import time
from http.client import HTTPException
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

from benchmark_pairs import ROOT, manifest, pairs


# HF repository and revision, ZIP size, first required byte, cache name, and
# SHA-256 of the bytes from the first required byte through EOF.
ARCHIVES = {
    "dehaze": (
        "desonglll/reside-SOTS/resolve/04dd3b3eb281637d2e3a0232368c43fce846e505/SOTS.zip",
        434690507, 0, "sots.zip",
        "428281b4beaced69e105a5a3bacee6d246cb24f89de45d002e5f3366f1c871bf",
    ),
    "deblur": (
        "Michael-Li-Hugging/GoPro_data/resolve/dc189889e5d0d01a8bae1e3168bde48459761c12/GoPro.zip",
        6502917124, 4122982736, "gopro-test.suffix",
        "e1652b65d9307381b338c865581c75eae757324843cda69206aabc79fc67f9e9",
    ),
}


def download(task, raw):
    source, size, start, name, expected = ARCHIVES[task]
    raw.mkdir(parents=True, exist_ok=True)
    path = raw / name
    partial = path.with_suffix(path.suffix + ".part")
    failures = 0
    while not path.exists():
        offset = start + (partial.stat().st_size if partial.exists() else 0)
        if offset >= size:
            break
        end = min(offset + 48_000_000, size) - 1
        request = Request("https://huggingface.co/datasets/" + source,
                          headers={"Range": f"bytes={offset}-{end}"})
        try:
            with urlopen(request, timeout=60) as response:
                if (response.status != 206 or
                        response.headers.get("Content-Range") != f"bytes {offset}-{end}/{size}"):
                    raise ValueError(f"{task}: mirror did not return the requested ZIP range")
                with partial.open("ab") as out:
                    left = end - offset + 1
                    while left:
                        block = response.read(min(left, 1024 * 1024))
                        if not block:
                            raise ConnectionError("incomplete response")
                        out.write(block)
                        left -= len(block)
            failures = 0
            print(f"{task}: {end + 1 - start:,}/{size - start:,} bytes", flush=True)
        except (OSError, HTTPException):
            failures += 1
            if failures >= 8:
                raise
            time.sleep(min(1 << failures, 15))

    candidate = path if path.exists() else partial
    with candidate.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError(f"Checksum mismatch for {candidate}. Move the incompatible cache aside and retry.")
    if candidate != path:
        partial.replace(path)
    return path, start


class ZipSuffix:
    """Keep the original ZIP64 offsets without storing GoPro's training data."""

    def __init__(self, handle, start):
        self.handle, self.start = handle, start

    def seek(self, offset, whence=os.SEEK_SET):
        if whence == os.SEEK_SET:
            offset -= self.start
        return self.handle.seek(offset, whence) + self.start

    def tell(self):
        return self.handle.tell() + self.start

    def read(self, size=-1):
        return self.handle.read(size)

    def seekable(self):
        return True


def members(task, name):
    if task == "dehaze":
        yield f"SOTS/outdoor/hazy/{name}.jpg", f"input/{name}.jpg"
        yield f"SOTS/outdoor/gt/{name.split('_')[0]}.png", f"target/{name}.png"
    else:
        for side in ("input", "target"):
            yield f"GoPro/test/GoPro/{side}/{name}.png", f"{side}/{name}.png"


def prepare(task, root):
    test = root / "test"
    ids = [row["id"] for row in manifest() if row["task"] == task]
    missing = [(member, test / task / rel) for name in ids for member, rel in members(task, name)
               if not (test / task / rel).is_file()]
    if missing:
        path, start = download(task, root / "raw")
        with path.open("rb") as f, ZipFile(ZipSuffix(f, start)) as z:
            for member, dest in missing:
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp = dest.with_suffix(dest.suffix + ".part")
                tmp.write_bytes(z.read(member))
                tmp.replace(dest)
        print(f"{task}: extracted {len(missing):,} files. Checking all benchmark pairs.", flush=True)
    # Recreate the actual benchmark crop and compare every input PSNR.
    count = 0
    for count, _ in enumerate(pairs(task, root=test), 1):
        if count % 100 == 0:
            print(f"{task}: checked {count:,}/{len(ids):,} pairs", flush=True)
    if count != len(ids):
        raise ValueError(f"{task}: checked {count} of {len(ids)} benchmark pairs")
    print(f"{task}: verified all {count:,} IDs, dimensions and input PSNRs", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tasks", nargs="*", metavar="TASK", help="dehaze or deblur (default: both)")
    parser.add_argument("--datasets", type=Path, default=ROOT / "datasets",
                        help="Parent directory for raw/ and test/")
    args = parser.parse_args()
    if any(task not in ARCHIVES for task in args.tasks):
        parser.error("supported tasks: dehaze deblur")
    for task in args.tasks or ARCHIVES:
        prepare(task, args.datasets)
