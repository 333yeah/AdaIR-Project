"""Validate the effect of an empty low-frequency mask with real forward hooks."""
import phase3 as p
from net.model import Chanel_Cross_Attention
from phase3 import torch, Image, np, src, out, ROOT, sys
state=torch.load(ROOT/'checkpoints/adair5d.ckpt',map_location='cpu',weights_only=True)['state_dict']
net=p.AdaIR(decoder=True)
net.load_state_dict({k.removeprefix('net.'):v for k,v in state.items()})
net.eval().cuda()
branches={getattr(net,f'fre{i}').channel_cross_h:i for i in (1,2,3)}
records=[]
def hook(frame,event,arg):
    if event!='return' or frame.f_code is not Chanel_Cross_Attention.forward.__code__:return
    d=frame.f_locals
    if d['self'] not in branches:return
    attn=d['attn']
    q=d['q'].abs().max().item()
    err=float((attn-1/attn.size(-1)).abs().max())
    records.append(dict(sample=sample,stage=branches[d['self']],low_guide_max=d['x'].max().item(),
                        q_max=q,uniform_error=err,output_rms=float(arg.square().mean().sqrt())))
with torch.inference_mode():
    for sample in ['denoise_25/227092','derain/rain-050','enhance/669','dehaze/0073_0.8_0.16']:
        folder=src/sample
        x=torch.tensor(np.array(Image.open(folder/'input.png'))).permute(2,0,1).contiguous()[None].cuda().float()/255
        sys.setprofile(hook)
        try:y=net(x)
        finally:sys.setprofile(None)
        assert torch.equal(net(x),y)
        ref=np.array(Image.open(folder/'restored.png'))
        result=y[0].clamp(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy()
        print(sample,'max diff from phase 2',np.max(np.abs(ref.astype(float)-result)))
assert len(records)==12
p.write_rows('attention.csv',records)
