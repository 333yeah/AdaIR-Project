"""Independent, denser sweep of the phase 3 resolution probe."""
import phase3 as p
from phase3 import torch, Image, np, ROOT, sys, json, csv
@torch.inference_mode()
def run():
    p.net=p.AdaIR(decoder=True)
    state=torch.load(ROOT/'checkpoints/adair5d.ckpt',weights_only=True,map_location='cpu')['state_dict']
    p.net.load_state_dict({k.removeprefix('net.'):v for k,v in state.items()})
    p.net.eval().cuda()
    p.export=False
    data=[]
    for task in ('dehaze','enhance'):
        key=p.sel[task][0]
        img=Image.open(p.src/task/key/'input.png')
        w,h=img.size
        r=min(w,h)//2
        field=img.crop((w//2-r,h//2-r,w//2+r,h//2+r))
        for size in range(256,769,64):
            p.layers=[]
            a=np.array(field.resize((size,size),Image.Resampling.LANCZOS))
            x=torch.from_numpy(a).permute(2,0,1)[None].contiguous().cuda().float()/255
            sys.setprofile(p.capture)
            try:y=p.net(x)
            finally:sys.setprofile(None)
            assert len(p.layers)==3
            if size%256==0:
                dst=ROOT/f'trace/scale-{key}-{size}/output.png'
                assert np.array_equal(np.array(Image.open(dst)),y[0].clip(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy())
            for d in p.layers:data.append(dict(scene=key,size=size,**d))
            print(key,size,data[-1]['bins'],data[-1]['energy'])
    with open(ROOT/'resolution.csv','w',newline='') as f:
        wr=csv.DictWriter(f,fieldnames=list(data[0]))
        wr.writeheader()
        wr.writerows(data)
    (ROOT/'sweep.js').write_text('const SWEEP='+json.dumps([d for d in data if d['stage']==3])+';')
if __name__=='__main__':run()
