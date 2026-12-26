from inference import ROOT, AdaIR, torch, Image, np, scores, json, time
import argparse
import zlib
base=ROOT/'datasets/test'
out=ROOT/'results/phase2'
parser=argparse.ArgumentParser()
parser.add_argument('tasks',nargs='+')
parser.add_argument('--limit',type=int,default=0)
args=parser.parse_args()
if not torch.cuda.is_available():
    raise SystemExit("CUDA unavailable. Benchmark paused. No CPU fallback.")
device='cuda'
torch.set_num_threads(6)
print(device)
model=AdaIR(decoder=True)
weights=torch.load(ROOT/'checkpoints/adair5d.ckpt',map_location='cpu',weights_only=True)['state_dict']
model.load_state_dict({k.removeprefix('net.'):v for k,v in weights.items()},strict=True)
model.eval().to(device)

def read(p):
    with Image.open(p) as img:
        a=np.array(img.convert('RGB'))
    h,w=a.shape[:2]
    y,x=h%16//2,w%16//2
    return a[y:y+h//16*16,x:x+w//16*16]

@torch.inference_mode()
def predict(src):
    if device=='cuda': torch.cuda.reset_peak_memory_stats()
    x=torch.from_numpy(src.copy()).permute(2,0,1).contiguous()[None].to(device).float()/255
    if device=='cuda': torch.cuda.synchronize()
    t=time.perf_counter()
    y=model(x)
    if device=='cuda': torch.cuda.synchronize()
    ms=(time.perf_counter()-t)*1000
    if not torch.isfinite(y).all(): raise ValueError('nonfinite')
    return y[0].clamp(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy(),ms

for task in args.tasks:
    sigma=int(task.split('_')[1]) if task.startswith('denoise_') else 0
    folder=base/('denoise' if sigma else task)
    paths=sorted((folder/'target' if sigma else folder/'input').glob('*.*'))
    assert len(paths)==(68 if sigma else dict(enhance=15,derain=100,dehaze=500,deblur=1111)[task])
    if args.limit and args.limit<len(paths):
        paths=[paths[i] for i in np.linspace(0,len(paths)-1,args.limit,dtype=int)]
    for i,p in enumerate(paths):
        dst=out/task/p.stem
        dst.mkdir(parents=True,exist_ok=True)
        meta=dst/'metrics.json'
        if meta.exists() and json.loads(meta.read_text()).get('device')=='cuda': continue
        gt=read(p if sigma else folder/'target'/(p.stem+'.png'))
        if sigma:
            noise=np.random.RandomState(zlib.crc32(p.name.encode())).randn(*gt.shape)
            src=np.clip(gt+sigma*noise,0,255).astype(np.uint8)
        else: src=read(p)
        assert gt.shape==src.shape,(p,gt.shape,src.shape)
        y,ms=predict(src)
        peak=torch.cuda.max_memory_allocated()/2**20 if device=='cuda' else 0
        for name,a in [('input',src),('restored',y),('target',gt)]:
            Image.fromarray(a).save(dst/(name+'.png'),compress_level=1)
        d=dict(task=task,id=p.stem,width=src.shape[1],height=src.shape[0],ms=ms,peak_MiB=peak,device=device)
        for name,a in [('input',src),('restored',y)]:
            for k,v in scores(gt,a).items(): d[name+'_'+k]=v
        for k in ['psnr_db','ssim']: d['gain_'+k]=d['restored_'+k]-d['input_'+k]
        meta.write_text(json.dumps(d,indent=2))
        if i%10==0 or i+1==len(paths):print(task,i+1,len(paths),p.name,round(d['restored_psnr_db'],2),round(peak))
