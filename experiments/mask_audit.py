"""A fixed-gamma gradient probe and separate descriptive checkpoint statistics."""
import csv
import json
import math
import statistics
import sys

import torch
import torch.nn.functional as F

from weights import ROOT, AdaIR, FreModule, state

GAMMA = 0.1


def probe(net, *inputs):
    """Use random weights, holding the attention multiplier away from zero.

    With gamma initialized to zero, the residual branch's gradients are
    initially zero for a different reason. This is a diagnostic backward pass,
    not an optimizer update or a reconstruction of training history.
    """
    for module in net.modules():
        if isinstance(module, FreModule):
            torch.nn.init.constant_(module.para1, GAMMA)
    masks = []

    def watch(frame, event, arg):
        if event == "return" and arg is not None and frame.f_code is FreModule.fft.__code__:
            d = frame.f_locals
            masks.append(dict(h=d["h"], w=d["w"], rh=int(d["h_"][0]), rw=int(d["w_"][0]),
                              bins=int(d["mask"][0, 0].sum())))

    net.train().zero_grad(set_to_none=True)
    target = torch.rand_like(inputs[-1])
    previous = sys.getprofile()
    sys.setprofile(watch)
    try:
        loss = F.l1_loss(net(*inputs), target)
    finally:
        sys.setprofile(previous)
    loss.backward()
    missing, zero = [], []
    for name, p in net.named_parameters():
        if p.grad is None:
            missing.append([name, p.numel()])
        elif not torch.isfinite(p.grad).all():
            raise ValueError(f"Nonfinite gradient in {name}")
        elif torch.count_nonzero(p.grad) == 0:
            zero.append([name, p.numel()])
    # Keep the union for compatibility with the equation viewer.
    return dict(gamma=GAMMA, masks=masks, missing=missing, zero=zero, dead=missing + zero,
                dead_values=sum(n for _, n in missing + zero),
                tensors=len(list(net.parameters())), values=sum(p.numel() for p in net.parameters()))


def factor_summary():
    with (ROOT / "masks.csv").open(encoding="utf-8-sig", newline="") as f:
        records = list(csv.DictReader(f))
    edges = [round(.488 + .002 * k, 3) for k in range(23)]
    factors = {}
    for s in "123":
        part = [r for r in records if r["stage"] == s]
        if len(part) != 1014:
            raise ValueError("Expected the separate 1,014-run frequency study")
        factors[s] = dict(opened=sum(int(r["bins"]) > 0 for r in part))
        for k in ("alpha", "beta"):
            v = [float(r[k]) for r in part]
            counts = [sum(a <= x < b for x in v) for a, b in zip(edges, edges[1:])]
            if sum(counts) != len(v):
                raise ValueError("Expand the factor histogram to cover all recorded values")
            factors[s][k] = dict(min=min(v), max=max(v), mean=statistics.mean(v),
                                 above_half=sum(x > .5 for x in v), n=len(v), counts=counts)
    return edges, factors


def main():
    torch.manual_seed(0)
    torch.set_num_threads(4)
    training = dict(size=128, **probe(AdaIR(decoder=True), torch.rand(2, 3, 128, 128)))
    opened = dict(feature=384, **probe(FreModule(96, num_heads=4, bias=False),
                                     torch.rand(1, 3, 384, 384), torch.randn(1, 96, 384, 384)))
    if (len(training["masks"]) != 3 or any(m["bins"] for m in training["masks"]) or
            len(opened["masks"]) != 1 or not opened["masks"][0]["bins"]):
        raise ValueError("Unexpected mask state for the probe")
    for label, result in (("128 px patch", training), ("384 px block", opened)):
        print(label, result["masks"], "missing:", len(result["missing"]), "zero:", len(result["zero"]))

    # A distributional comparison to PyTorch's default U(-b, b) is not a
    # before/after comparison. The original initial tensors are unavailable.
    sd, source = state()
    groups = {
        "mask generator": ["rate_conv.0.weight", "rate_conv.2.weight"],
        "never called": ["conv.weight", "score_gen.weight"],
        "low-branch query": ["channel_cross_h.q.weight", "channel_cross_h.q_dwconv.weight"],
        "trained control": ["channel_cross_l.q.weight", "conv1.weight"],
    }
    gradients = {name: status for status in ("missing", "zero") for name, _ in training[status]}
    rows = []
    for i in (1, 2, 3):
        for group, names in groups.items():
            for name in names:
                key = f"fre{i}.{name}"
                w = sd[key].float()
                b = 1 / math.sqrt(w[0].numel())
                rows.append(dict(block=i, group=group, tensor=name, values=w.numel(),
                                 fan_in=w[0].numel(), init_bound=b, max_over_bound=float(w.abs().max()) / b,
                                 std_over_init=float(w.std()) / (b / math.sqrt(3)),
                                 probe_gamma=GAMMA, probe_gradient=gradients.get(key, "nonzero")))
    temps = {k: [[round(float(v), 6) for v in sd[f"fre{i}.{k}.temperature"].flatten()]
                 for i in (1, 2, 3)] for k in ("channel_cross_h", "channel_cross_l", "channel_cross_agg")}
    edges, factors = factor_summary()
    out = dict(weights=source, training=training, opened=opened, tensors=rows, temperatures=temps,
               edges=edges, factors=factors)
    with (ROOT / "mask-audit.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    data = json.dumps(out, separators=(",", ":"), allow_nan=False)
    (ROOT / "audit.js").write_text(f"const AUDIT={data};\n", encoding="utf-8")


if __name__ == "__main__":
    main()
