"""Verify the GPU evaluation cohort and recompute metrics on all showcase PNGs."""
import csv
import json
from pathlib import Path
import numpy as np
from PIL import Image
from skimage.metrics import peak_signal_noise_ratio, structural_similarity

root = Path(__file__).resolve().parents[1]
out = root/'results/phase2'
page = out/'showcase'
sizes = dict(enhance=15, denoise_25=68, derain=100, dehaze=100, deblur=10)
with (out/'metrics.csv').open(encoding='utf-8-sig') as f:
    rows = list(csv.DictReader(f))
assert len(rows) == sum(sizes.values())
for task, n in sizes.items():
    subset = [r for r in rows if r['task']==task]
    folder = 'denoise/target' if task=='denoise_25' else task+'/input'
    names = sorted((root/'datasets/test'/folder).glob('*.*'))
    expected = {names[i].stem for i in np.linspace(0,len(names)-1,n,dtype=int)}
    assert {r['id'] for r in subset}==expected, task
    for r in subset:
        assert r['device']=='cuda'
        for k in ('input','restored','target'):
            with Image.open(out/task/r['id']/(k+'.png')) as image:
                assert image.size==(int(r['width']),int(r['height']))
    print(task,n,'GPU records verified')
samples=json.loads((page/'samples.json').read_text())
assert {s['task'] for s in samples}==set(sizes)
for s in samples:
    images={}
    for k,p in s['assets'].items():
        assert (page/p).read_bytes()==(out/s['task']/s['id']/(k+'.png')).read_bytes()
        images[k]=np.asarray(Image.open(page/p))
    for k in ('input','restored'):
        x,y=images['target'],images[k]
        assert abs(peak_signal_noise_ratio(x,y,data_range=255)-s[k+'_psnr_db'])<1e-7
        assert abs(structural_similarity(x,y,channel_axis=-1,data_range=255)-s[k+'_ssim'])<1e-7
print(len(samples),'sample triplets and scores verified')
