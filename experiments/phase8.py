"""Capture FMoM tensors without modifying AdaIR, verify and join shared clean scenes."""
from phase3 import torch, Image, np, ROOT, src, save, scale, AdaIR, scores
import csv,json,shutil
from collections import Counter
web=ROOT
dest=web/'study'
dest.mkdir(exist_ok=True)
def read(path):return np.array(Image.open(path).convert('RGB'))
def rows(f):return list(csv.DictReader(f.open(encoding='utf-8-sig')))
def table(file,data):
    with (dest/file).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(data[0]))
        w.writeheader()
        w.writerows(data)

@torch.inference_mode()
def trace():
    net=AdaIR(decoder=True)
    state=torch.load(ROOT/'checkpoints/adair5d.ckpt',weights_only=True,map_location='cpu')['state_dict']
    net.load_state_dict({k.removeprefix('net.'):v for k,v in state.items()})
    net.eval().cuda()
    m=net.fre3.frequency_refine
    capture={}
    def hook(name):
        def record(module,args,value):
            capture[name]=value
            if name=='fusion':capture['low'],capture['high']=args
        return record
    for layer,key in [(m.SpatialGate,'spatial'),(m.ChannelGate,'channel'),(m,'fusion'),(net.fre3,'decoder')]:
        layer.register_forward_hook(hook(key))
    data={}
    for key in ['scale-0073_0.8_0.16-512','scale-669-512','denoise_25-227092-25','derain-rain-050-0','denoise_25-210088-25','derain-rain-033-0']:
        folder=web/'trace'/key
        capture.clear()
        x=torch.from_numpy(read(folder/'input.png')).permute(2,0,1)[None].contiguous().cuda().float()/255
        y=net(x)
        out=y[0].clip(0,1).mul(255).round().byte().permute(1,2,0).cpu().numpy()
        assert np.array_equal(out,read(folder/'output.png')),key
        s,c=capture['spatial'],capture['channel']
        capture['weightedLow']=capture['low']*s
        capture['weightedHigh']=capture['high']*c
        torch.testing.assert_close(m.proj(capture['weightedLow']+capture['weightedHigh']),capture['fusion'])
        for k,v in capture.items():
            if k=='channel':continue
            a=v[0].abs().mean(0)
            save(dest/key/(k+'.png'),scale(a) if k!='spatial' else np.rint(a.cpu().numpy()*255).astype('uint8'))
        data[key]=dict(channel=c.flatten().tolist(),spatial=[s.min().item(),s.max().item()])
        print(key,len(data[key]['channel']),data[key]['spatial'])
    return data

def matched():
    data=[]
    seen=set()
    manifest=rows(src/'shared_reference.csv')
    for row in sorted(manifest,key=lambda r:(r['bsd68'] not in ('210088','227092'),r['bsd68'],r['rain100l'])):
        key,rain=row['bsd68'],row['rain100l']
        a,b=src/'denoise_25'/key,src/'derain'/rain
        gt=read(a/'target.png')
        assert np.array_equal(gt,read(b/'target.png'))
        if gt.tobytes() in seen:continue
        seen.add(gt.tobytes())
        record=dict(bsd=key,rain=rain)
        folder=dest/key
        folder.mkdir(exist_ok=True)
        shutil.copyfile(a/'target.png',folder/'target.png')
        for name,f in [('noise',a),('rain',b)]:
            for mode in ('input','restored'):
                file=f/(mode+'.png')
                img=read(file)
                shutil.copyfile(file,folder/(name+'-'+mode+'.png'))
                for k,v in scores(gt,img).items():record[name+'_'+mode+'_'+k]=v
            residual=(read(f/'input.png').astype(float)-gt).mean(2)
            fft=np.log1p(np.abs(np.fft.fftshift(np.fft.fft2(residual))))
            save(folder/(name+'-fft.png'),np.rint(255*fft/fft.max()).astype('uint8'))
        data.append(record)
    assert len(data)==24
    table('pairs.csv',data)
    for k in list(data[0])[2:]:print(k,np.mean([d[k] for d in data]))
    return data
if __name__=='__main__':
    features=trace()
    pairs=matched()
    (dest/'records.js').write_text('const GATES='+json.dumps(features)+';\nconst MATCHED='+json.dumps(pairs)+';')
