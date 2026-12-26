"""Summarize phase 3, verify saved tensors and build file:// compatible data."""
import json, csv, base64, sys
from pathlib import Path
from PIL import Image
import numpy as np
from collections import defaultdict
root=Path(__file__).resolve().parents[1]
out=root/'results/phase3'
web=out/'lab'
def table(name,rows):
    with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)

rows=[json.loads(f.read_text()) for f in sorted((out/'records').glob('*.json'))]
group=defaultdict(list)
images=[]
masks=[]
subset=[]
sel=json.loads((root/'results/phase2/selection.json').read_text())
for d in rows:
    scene=d['scene']
    task=d['task']
    if task!='scale':
        group[task,d['sigma']].append(d)
        images.append({k:v for k,v in d.items() if k!='layers'})
    assert len(d['layers'])==3
    for v in d['layers']:
        h,w,r,s=v['h'],v['w'],v['rh'],v['rw']
        assert r==int((h//128)*v['alpha']) and s==int((w//128)*v['beta'])
        assert v['error']<1e-4
        masks.append(dict(scene=scene,**v))
        if not d['export']:continue
        path=web/'trace'/scene/str(v['stage'])
        with np.load(out/'raw'/scene/('fre%d.npz'%v['stage'])) as z:
            m=z['mask']
            assert np.array_equal(m*255,np.asarray(Image.open(path/'mask.png')))
            expected=np.zeros((h,w))
            expected[h//2-r:h//2+r,w//2-s:w//2+s]=1
            assert np.array_equal(m,expected)
            ft=z['fft_ch0']
            a,b=[np.fft.ifft2(np.fft.ifftshift(ft*k),norm='forward') for k in (m,1-m)]
            assert np.max(np.abs(a+b-z['projected_ch0']))<1e-4
            assert np.allclose(np.asarray(Image.open(path/'low.png')),np.rint(255*(z['low']/max(z['low'].max(),1e-12))),atol=1)
            v['center']=m[h//2-8:h//2+8,w//2-8:w//2+8].flatten().tolist()
    if d['export']:
        im=Image.open(web/'trace'/scene/'input.png').convert('L')
        w,h=im.size
        side=min(w,h)
        gray=im.crop(((w-side)//2,(h-side)//2,(w+side)//2,(h+side)//2)).resize((256,256),Image.Resampling.LANCZOS)
        d['gray']=base64.b64encode(gray.tobytes()).decode()
        subset.append(d)
summary=[]
for (task,sigma),g in sorted(group.items()):
    control={r['id']:r for r in group[task,0]}
    if any(r['id'] not in control for r in g): continue
    def avg(k):return float(np.mean([q[k] for q in g])) if g[0][k]!=None else None
    delta=np.array([q['db']-control[q['id']]['db'] for q in g])
    summary.append(dict(task=task,sigma=sigma,n=len(g),input_db=avg('input_db'),db=avg('db'),input_ssim=avg('input_ssim'),ssim=avg('ssim'),
                        delta_vs_sigma0=float(delta.mean()),worse_vs_control=int((delta<0).sum()),
                        improve_input=sum(q['input_db'] is not None and q['db']>q['input_db'] for q in g)))
if '--preview' not in sys.argv:
    counts={'denoise_25':(68,[0,10,15,25,35,50,75]),'derain':(100,[0,25,50]),'dehaze':(100,[0,25]),'enhance':(15,[0,25]),'deblur':(2,[0])}
    for t,(n,levels) in counts.items():
        for s in levels:assert len(group[t,s])==n,(t,s,len(group[t,s]))
    assert len(rows)==1014 and len(subset)==50
table('metrics.csv',images)
table('masks.csv',masks)
table('summary.csv',summary)
for name in ('summary.csv','attention.csv'):
    if (out/name).exists():(web/name).write_bytes((out/name).read_bytes())
(web/'data.js').write_text('const DATA='+json.dumps(dict(cases=subset,summary=summary),separators=(',',':'),allow_nan=False)+';',encoding='utf8')
print(len(rows),'runs',len(subset),'web scenes',len(masks),'masks',max(v['error'] for v in masks))
for r in summary:print(r['task'],r['sigma'],r['n'],round(r['db'],3),round(r['ssim'],4),round(r['delta_vs_sigma0'],2))
