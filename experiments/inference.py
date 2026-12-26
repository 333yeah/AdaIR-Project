"""AdaIR-5D single-image CUDA inference and reproducible denoising check."""
import argparse
import json
from pathlib import Path
import statistics
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont
import torch
import torch.nn.functional as F
from skimage import data, metrics

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "third_party/AdaIR"))
from net.model import AdaIR


def scores(ref, prediction):
    return dict(psnr_db=float(metrics.peak_signal_noise_ratio(ref, prediction, data_range=255)),
                ssim=float(metrics.structural_similarity(ref, prediction, channel_axis=-1, data_range=255)))


def comparison(out, images):
    width, height = images[0][1].size
    canvas = Image.new("RGB", (3 * width + 32, height + 64), "#101b26")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=21)
    for i, (label, image) in enumerate(images):
        left = 8 + i * (width + 8)
        draw.text((left + 8, 16), label, font=font, fill="#e4f6ff")
        canvas.paste(image, (left, 56))
    canvas.save(out / "comparison.png")


@torch.inference_mode()
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="Already degraded image. Omit to run the astronaut test.")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    out = args.out or ROOT / "results" / ("phase1" if not args.input else "custom")
    out.mkdir(parents=True, exist_ok=True)
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA GPU required for this benchmark")
    if args.input:
        source = np.array(Image.open(args.input).convert("RGB"))
    else:
        clean = data.astronaut()
        noise = np.random.RandomState(42).randn(*clean.shape)
        source = np.clip(clean + 25 * noise, 0, 255).astype(np.uint8)
        Image.fromarray(clean).save(out / "reference.png")
    Image.fromarray(source).save(out / "input.png")
    ckpt = torch.load(ROOT / "checkpoints/adair5d.ckpt", map_location="cpu", weights_only=True)
    model = AdaIR(decoder=True)
    model.load_state_dict({k.removeprefix("net."): v for k, v in ckpt["state_dict"].items()}, strict=True)
    del ckpt
    model.eval().cuda()
    h, w = source.shape[:2]
    x = torch.from_numpy(source).permute(2, 0, 1).contiguous()[None].cuda().float() / 255
    x = F.pad(x, (0, -w % 16, 0, -h % 16), mode="replicate")
    torch.cuda.synchronize()
    torch.cuda.reset_peak_memory_stats()
    times = []
    for _ in range(4):
        start = time.perf_counter()
        y = model(x)
        torch.cuda.synchronize()
        times.append((time.perf_counter() - start) * 1000)
        result = y[0, :, :h, :w].permute(1, 2, 0).cpu().numpy()
        del y
    if not np.isfinite(result).all():
        raise ValueError("Non-finite pixels")
    restored = np.rint(result.clip(0, 1) * 255).astype(np.uint8)
    Image.fromarray(restored).save(out / "restored.png")
    report = dict(gpu=torch.cuda.get_device_name(), torch=str(torch.__version__), cuda=torch.version.cuda,
                  model="AdaIR-5D", dtype="FP32", width=w, height=h, batch_size=1,
                  input=str(args.input or "skimage.data.astronaut"),
                  peak_allocated_MiB=torch.cuda.max_memory_allocated() / 2**20,
                  peak_reserved_MiB=torch.cuda.max_memory_reserved() / 2**20,
                  cold_ms=times[0], warm_ms=times[1:], median_warm_ms=statistics.median(times[1:]))
    if not args.input:
        report.update(seed=42, sigma=25, noisy=scores(clean, source), restored=scores(clean, restored))
        comparison(out, [("Noisy input   /   sigma 25", Image.fromarray(source)),
                         ("AdaIR-5D", Image.fromarray(restored)), ("Clean reference", Image.fromarray(clean))])
    text = json.dumps(report, indent=2)
    (out / "metrics.json").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
