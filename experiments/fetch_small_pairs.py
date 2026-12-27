"""Optional test-set fetcher. Follow each dataset provider's terms of use.

Run python experiments/fetch_small_pairs.py [enhance denoise_25 derain].
Existing files are preserved. Every task is checked against per-image.csv.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest
from http.client import HTTPException
from pathlib import Path
from shutil import copyfileobj
import time
from urllib.request import urlopen
from zipfile import ZipFile

from PIL import Image

from benchmark_pairs import ROOT, manifest, pairs


TASKS = ("enhance", "denoise_25", "derain")
BSD = ("https://raw.githubusercontent.com/clausmichele/CBSD68-dataset/"
       "51a07a95884ac7c8bdd5d1614f9da781adc3c4a0/CBSD68/original")
LOL = "https://huggingface.co/datasets/apeanut/data4LLIE/resolve/main/LOLdataset/eval15"
RAIN = "https://huggingface.co/datasets/AaronCIH/PIR/resolve/main/Derain/Rain100L.zip"
RAIN_SHA256 = "4beeb9788effde191f7738fe0704ca59b97dc1d74f8be7d039c7b6e6b916bbc3"


def download(url, dest):
    if dest.is_file():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name("." + dest.name + ".part")
    for attempt in range(5):
        try:
            with urlopen(url, timeout=90) as src, tmp.open("wb") as out:
                copyfileobj(src, out)
            if url == RAIN:
                with tmp.open("rb") as f:
                    if file_digest(f, "sha256").hexdigest() != RAIN_SHA256:
                        raise OSError("Unexpected Rain100L archive checksum")
            else:
                with Image.open(tmp) as img:
                    img.verify()
            tmp.replace(dest)
            return
        except (OSError, HTTPException, SyntaxError) as error:
            tmp.unlink(missing_ok=True)
            if attempt == 4:
                raise OSError(f"Could not fetch {url}: {error}") from error
            time.sleep(2 ** attempt)


def prepare(task, root):
    ids = [r["id"] for r in manifest() if r["task"] == task]
    test = root / "test"
    if task == "derain":
        missing = []
        for name in ids:
            for side, member in (("input", "image/"), ("target", "gt/no")):
                dest = test / task / side / (name + ".png")
                if not dest.is_file():
                    missing.append((dest, f"Rain100L/{member}{name}.png"))
        if missing:
            archive = root / "raw/rain-pir.zip"
            download(RAIN, archive)
            with ZipFile(archive) as z:
                for dest, member in missing:
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    tmp = dest.with_suffix(".part")
                    tmp.write_bytes(z.read(member))
                    tmp.replace(dest)
    else:
        if task == "denoise_25":
            jobs = [(f"{BSD}/{k}.jpg", test / "denoise/target" / f"{k}.jpg") for k in ids]
        else:
            jobs = [(f"{LOL}/{level}/{k}.png", test / task / side / f"{k}.png")
                    for k in ids for level, side in (("low", "input"), ("high", "target"))]
        with ThreadPoolExecutor(max_workers=4) as pool:
            for job in [pool.submit(download, url, dest) for url, dest in jobs]:
                job.result()
    count = sum(1 for _ in pairs(task, source="prepared", root=test))
    print(f"{task}: verified {count} pairs against per-image.csv", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tasks", nargs="*", metavar="TASK", help=f"Default: {list(TASKS)}")
    parser.add_argument("--datasets", type=Path, default=ROOT / "datasets",
                        help="Parent directory for raw/ and test/")
    args = parser.parse_args()
    if set(args.tasks) - set(TASKS):
        parser.error(f"Choose tasks from {TASKS}")
    for name in args.tasks or TASKS:
        prepare(name, args.datasets)
