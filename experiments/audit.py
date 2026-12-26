"""Verify image integrity, paired dimensions and sizes before running AdaIR."""
import csv
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]/'datasets/test'
def inspect(path):
    with Image.open(path) as im:
        size=im.size
        im.verify()
    return size

with (root.parent/'manifest.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['task','id','input','target','width','height'])
    for task,n in dict(denoise=68,enhance=15,derain=100,dehaze=500,deblur=1111).items():
        inputs={p.stem:p for p in (root/task/'input').glob('*.*')}
        targets={p.stem:p for p in (root/task/'target').glob('*.*')}
        assert len(targets)==n,(task,len(targets))
        if task!='denoise':assert inputs.keys()==targets.keys()
        for key,gt in sorted(targets.items()):
            size=inspect(gt)
            src=inputs.get(key)
            if src:assert inspect(src)==size,(src,gt)
            w.writerow([task,key,src.relative_to(root).as_posix() if src else 'synthetic',gt.relative_to(root).as_posix(),*size])
        print(task,n,'verified')
