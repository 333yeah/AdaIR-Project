"""Load AdaIR-5D in FP32 from the official checkpoint or its pinned F32 copy."""
from functools import lru_cache
from hashlib import file_digest, sha256
import sys

import numpy as np
import torch

from benchmark_pairs import ROOT


MODEL = ROOT / "third_party/AdaIR"
# net/model.py at ccb8b98. Normalize Windows line endings.
MODEL_SHA256 = "0c3174ddce0c09fa9cf283f1c436a9e5e3075becfb863c727d3fff90e97a19c3"
if not (MODEL / "net/model.py").is_file():
    raise FileNotFoundError(f"Check out c-yn/AdaIR at ccb8b98 under {MODEL}")
if sha256((MODEL / "net/model.py").read_text(encoding="utf-8").encode()).hexdigest() != MODEL_SHA256:
    raise ValueError(f"Expected the official net/model.py at ccb8b98 in {MODEL}")
sys.path.insert(0, str(MODEL))
from net.model import AdaIR, FreModule

OFFICIAL = ROOT / "checkpoints/adair5d.ckpt"
COPY = ROOT / "checkpoints/adair-5d-f32.gguf"
# cstr/adair-GGUF on Hugging Face.
COPY_SHA256 = "56840ae2263759d0c8ae97ce6c1cfd83be1e78f7e4ecf5d4b580e0619cfd9189"


@lru_cache(maxsize=1)
def checkpoint():
    path = OFFICIAL if OFFICIAL.is_file() else COPY
    if not path.is_file():
        raise FileNotFoundError(f"Missing {OFFICIAL}. The optional F32 copy {COPY} is absent too.")
    with path.open("rb") as f:
        digest = file_digest(f, "sha256").hexdigest()
    if path == COPY and digest != COPY_SHA256:
        raise ValueError(f"Incomplete or unexpected GGUF checkpoint: {path}")
    return path, digest


def state():
    path, _ = checkpoint()
    if path == OFFICIAL:
        sd = torch.load(path, map_location="cpu", weights_only=True)["state_dict"]
    else:
        import gguf
        reader = gguf.GGUFReader(path)
        if any(t.tensor_type.name != "F32" for t in reader.tensors):
            raise ValueError("Expected a full-precision GGUF copy")
        sd = {t.name: torch.from_numpy(np.array(t.data)) for t in reader.tensors}
    return {k.removeprefix("net."): v for k, v in sd.items()}, path.name


def load(device="cpu"):
    sd, source = state()
    net = AdaIR(decoder=True)
    net.load_state_dict(sd, strict=True)
    return net.eval().float().to(device), source
