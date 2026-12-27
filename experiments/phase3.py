"""Read internal tensors on the unmodified FreModule.fft return event."""
import csv, sys, zlib, json, math
from inference import ROOT, torch, np, Image, AdaIR, scores
from net.model import FreModule
from pathlib import Path
src=ROOT/'results/phase2'
out=ROOT/'results/phase3'
web=out/'lab'
sel=json.loads((src/'selection.json').read_text())
torch.set_num_threads(3)

def save(path,arr):
    path.parent.mkdir(parents=True,exist_ok=True)
    Image.fromarray(arr).save(path,compress_level=2)

def scale(t):
    a=t.cpu().numpy()
    return np.rint(a*255/max(a.max(),1e-12)).astype('uint8')

def capture(frame,event,arg):
    if event!='return' or frame.f_code is not FreModule.fft.__code__ or arg is None:return
    d=frame.f_locals
    m=d['mask'][0]
    assert torch.equal(m,m[:1].expand_as(m))
    c,h,w=m.shape
    mask=m[0]
    a,b=d['threshold'].flatten().tolist()
    hh,hw=int(d['h_']),int(d['w_'])
    bins=int(mask.sum())
    assert bins==4*hh*hw
    low=d['fft_low'][0]
    high=d['fft_high'][0]
    power=low.abs().square().sum()
    share=float(power/(power+high.abs().square().sum()))
    rec=torch.fft.ifft2(d['self'].unshift((low+high)[None]),norm='forward').real
    err=(rec-d['x']).abs().max().item()
    assert err<1e-4
    idx=len(layers)+1
    assert d['self'] is getattr(net,f'fre{idx}')
    info=dict(stage=idx,h=h,w=w,channels=c,alpha=a,beta=b,rh=hh,rw=hw,bins=bins,energy=share,error=err)
    layers.append(info)
    if export:
        folder=web/'trace'/scene/str(idx)
        save(folder/'mask.png',scale(mask))
        mag=d['fft'][0].abs().mean(0)
        save(folder/'spectrum.png',scale(torch.log1p(mag/mag.mean().clamp_min(1e-12))))
        arrays={'mask':mask.byte(),'spectrum':mag,'low':d['low'][0].mean(0),'high':d['high'][0].mean(0),
                'projected_ch0':d['x'][0,0],'fft_ch0':d['fft'][0,0]}
        for k in ('low','high'):save(folder/(k+'.png'),scale(arrays[k]))
        raw=out/'raw'/scene
        raw.mkdir(parents=True,exist_ok=True)
        np.savez_compressed(raw/f'fre{idx}.npz',**{k:v.cpu().numpy() for k,v in arrays.items()})

def write_rows(name,rows):
    with (out/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)

@torch.inference_mode()
def run():
    global layers,scene,net,export
    net=AdaIR(decoder=True)
    state=torch.load(ROOT/'checkpoints/adair5d.ckpt',map_location='cpu',weights_only=True)['state_dict']
    net.load_state_dict({k.removeprefix('net.'):v for k,v in state.items()},strict=True)
    net.eval().cuda()
    for task,levels in [('denoise_25',[0,10,15,25,35,50,75]),('derain',[0,25,50]),('enhance',[0,25]),('dehaze',[0,25]),('deblur',[0])]:
        paths=sorted((src/task).glob('*/metrics.json'))
        # The frequency study uses the original 100 evenly spaced SOTS images.
        if task=='dehaze' and len(paths)==500:
            paths=[paths[i] for i in np.linspace(0,499,100,dtype=int)]
        if task=='deblur':paths=[p for p in paths if p.parent.name in sel[task][:2]]
        for j,p in enumerate(paths):
            folder=p.parent
            key=folder.name
            ref=np.array(Image.open(folder/'target.png'))
            base=ref if task=='denoise_25' else np.array(Image.open(folder/'input.png'))
            seed=zlib.crc32((key+('.jpg' if task=='denoise_25' else '.png')).encode())
            noise=np.random.RandomState(seed).randn(*ref.shape)
            for sigma in levels:
                scene=f'{task}-{key}-{sigma}'
                record=out/'records'/(scene+'.json')
                if record.exists():continue
                export=key in sel[task][:3]
                image=np.clip(base+sigma*noise,0,255).astype('uint8')
                if task=='denoise_25' and sigma==25:assert np.array_equal(image,np.array(Image.open(folder/'input.png')))
                x=torch.from_numpy(image).permute(2,0,1).contiguous()[None].cuda().float()/255
                layers=[]
                sys.setprofile(capture)
                try:y=net(x)
                finally:sys.setprofile(None)
                assert len(layers)==3 and torch.isfinite(y).all()
                result=y[0].clamp(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy()
                del y,x
                if export:
                    dest=web/'trace'/scene
                    save(dest/'input.png',image)
                    save(dest/'output.png',result)
                    save(dest/'target.png',ref)
                before=scores(ref,image) if not np.array_equal(image,ref) else dict(psnr_db=None,ssim=1.)
                after=scores(ref,result)
                row=dict(task=task,id=key,sigma=sigma,scene=scene,export=export,seed=seed,
                         input_db=before['psnr_db'],input_ssim=before['ssim'],db=after['psnr_db'],ssim=after['ssim'])
                record.parent.mkdir(parents=True,exist_ok=True)
                record.write_text(json.dumps(dict(**row,layers=layers),allow_nan=False))
            if j%10==0:print(task,j+1,len(paths),key,layers[-1],flush=True)

if __name__=='__main__':run()
