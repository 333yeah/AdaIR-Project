"""Controlled mask probe. Same square field, resized before AdaIR."""
import phase3 as p
from phase3 import torch, np, Image, ROOT, json, sys, src, web, out, save
@torch.inference_mode()
def run():
    p.net=p.AdaIR(decoder=True)
    state=torch.load(ROOT/'checkpoints/adair5d.ckpt',weights_only=True,map_location='cpu')['state_dict']
    p.net.load_state_dict({k.removeprefix('net.'):v for k,v in state.items()})
    p.net.eval().cuda()
    p.export=True
    for task in ('enhance','dehaze'):
        key=p.sel[task][0]
        img=Image.open(src/task/key/'input.png')
        w,h=img.size
        r=min(w,h)//2
        field=img.crop((w//2-r,h//2-r,w//2+r,h//2+r))
        for size in (256,512,768):
            p.scene=f'scale-{key}-{size}'
            dest=web/'trace'/p.scene
            p.layers=[]
            a=np.array(field.resize((size,size),Image.Resampling.LANCZOS))
            x=torch.from_numpy(a).permute(2,0,1)[None].contiguous().cuda().float()/255
            sys.setprofile(p.capture)
            try: y=p.net(x)
            finally: sys.setprofile(None)
            assert len(p.layers)==3
            save(dest/'input.png',a)
            save(dest/'output.png',y[0].clip(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy())
            d=dict(task='scale',id=key,scene=p.scene,size=size,sigma=None,export=True,layers=p.layers)
            (out/'records'/(p.scene+'.json')).write_text(json.dumps(d))
            print(p.scene,[v['bins'] for v in p.layers])
if __name__=='__main__':run()
