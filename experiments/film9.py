"""Deterministic 60 s silent project film. Run from project root."""
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont, ImageOps
import csv,math,subprocess,json,sys
root=Path(__file__).resolve().parents[1]
site=root
out=root/'results/phase9'
ff=str(next((out/'tools/imageio_ffmpeg/binaries').glob('ffmpeg*.exe')))
W,H=1920,1080
fps=24
bg='#071422'
mint='#85efd5'
ice='#ecf6ff'
muted='#b0c7da'
blue='#83b7ff'
samples=json.loads((site/'samples.js').read_text().splitlines()[0].split('=',1)[1][:-1])
rows=list(csv.DictReader(open(site/'resolution.csv')))
city='scale-0073_0.8_0.16-512'
gate=json.loads((site/'study/records.js').read_text().splitlines()[0].split('=',1)[1][:-1])[city]
scenes=[
('dehaze','0073_0.8_0.16','Dehazing','SOTS-Outdoor','Look at the reflections on the glass.'),
('enhance','669','Low-light enhancement','LOL-v1','The bowling lanes emerge from the shadows.'),
('derain','rain-078','Deraining','Rain100L','Watch the sky above the tree line.'),
('denoise_25','210088','Denoising','BSD68   /   Gaussian noise, σ = 25','Look for fine edges around the clownfish.'),
('deblur','GOPR0384_11_00-000001','Motion deblurring','GoPro','Compare the outlines of people in the square.')]
sets=[next(d for d in samples if d['id']==a[1]) for a in scenes]
@lru_cache(None)
def font(n,b):return ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib' if b else 'segoeui')+'.ttf',n)
@lru_cache(80)
def photo(file,w,h):
    return ImageOps.fit(Image.open(site/file).convert('RGB'),(w,h),method=Image.Resampling.LANCZOS)
def text(x,y,t,n=40,col=ice,b=False,anc='lm'):
    f=font(n,b)
    bounds=draw.textbbox((x,y),t,font=f,anchor=anc)
    assert bounds[0]>=0 and bounds[2]<=W,(t,bounds)
    draw.text((x,y),t,font=f,anchor=anc,fill=col)
def rect(x,y,w,h,c):draw.rectangle((x,y,x+w-1,y+h-1),fill=c)
def ease(q):return .5-.5*math.cos(math.pi*min(1,max(0,q)))
def tile(f,x,y,w,h):im.paste(photo(f,w,h),(x,y))
def wipe(a,b,x,y,w,h,r):
    tile(b,x,y,w,h)
    k=int(w*r)
    if k:im.paste(photo(a,w,h).crop((0,0,k,h)),(x,y))
    rect(x+k-2,y,4,h,ice)
    draw.ellipse((x+k-17,y+h//2-17,x+k+17,y+h//2+17),fill=mint,outline=bg,width=3)
def head(i,title):
    text(84,64,'AdaIR   /   INDEPENDENT REPRODUCTION',29,mint,True)
    text(1836,64,i,30,muted,True,'rm')
    text(84,160,title,69,ice,True)
def frame(t):
    global im,draw
    im=Image.new('RGB',(W,H),bg);draw=ImageDraw.Draw(im)
    if t<4:
        text(86,92,'ICLR 2025     /     INDEPENDENT REPRODUCTION',32,mint,True)
        text(78,246,'AdaIR',168,ice,True)
        text(625,250,'One model, five restoration tasks',68,mint,True)
        for j,s in enumerate(sets):
            x=86+j*352
            wipe(s['assets']['input'],s['assets']['restored'],x,396,338,475,.94-.9*ease((t-j*.19-.35)/2.3))
            text(x+169,923,['Haze','Low light','Rain','Noise','Motion blur'][j],36,ice,True,'mm')
        text(86,1008,'Adaptive All-in-One Image Restoration via Frequency Mining and Modulation',32,muted)
    elif t<29:
        j=int((t-4)//5);f=(t-4)%5
        s=sets[j];task,_,title,dataset,tip=scenes[j]
        head('0'+str(j+1)+'   /   05      '+dataset,title)
        pos=.9-.81*ease((f-.45)/3)
        wipe(s['assets']['input'],s['assets']['restored'],86,247,1190,727,pos)
        for x,label in [(107,'Input'),(1104,'AdaIR')]:
            draw.rounded_rectangle((x,269,x+144,332),radius=12,fill=bg)
            text(x+72,300,label,32,ice,True,'mm')
        text(1348,296,'THIS IMAGE',31,muted,True)
        for k,y,name,n in [('psnr_db',413,'PSNR   /   dB',2),('ssim',637,'SSIM',4)]:
            text(1348,y,name,33,mint,True)
            text(1348,y+78,format(s['input_'+k],'.'+str(n)+'f')+'  →  '+format(s['restored_'+k],'.'+str(n)+'f'),48,ice,True)
        text(1348,883,'Input    →    Restored',34,muted)
        text(86,1022,tip,33,muted)
    elif t<36:
        head('PAIRED EXPERIMENT','Same photograph, different damage')
        f=t-29
        for j,task in enumerate(['noise','rain']):
            x=86+j*886
            text(x,265,['Gaussian noise','Rain streaks'][j],39,mint,True)
            d='study/227092/'+task+'-'
            wipe(d+'input.png',d+'restored.png',x,321,397,595,.94-.88*ease((f-.45)/3.6))
            tile(d+'fft.png',x+419,321,397,595)
            text(x,957,'Input  /  AdaIR',32,ice,True)
            text(x+419,957,'Residual spectrum',32,ice,True)
        text(86,1020,'Across 24 matched scenes we held image content fixed. The rain residual here has directional bands.',32,muted)
    elif t<43:
        head('DECODER BLOCK 3','When does the mask change?')
        index=min(8,int((t-36)*1.65))
        d=[r for r in rows if r['stage']=='3' and r['scene'].startswith('0073')][index]
        size=int(d['size']);on=int(d['bins'])>0
        tile('trace/'+city+'/input.png',86,277,600,600)
        for i in range(16):
            for j in range(16):
                rect(757+33*i,311+33*j,30,30,mint if on and i in (7,8) and j in (7,8) else '#1c394f')
        for y,a,b in [(345,'INPUT SIDE',str(size)+' px'),(551,'LOW BINS',d['bins']),(757,'ENERGY RETAINED',f"{float(d['energy'])*100:.2f}%")]:
            text(1370,y,a,29,muted,True);text(1370,y+76,b,64,mint,True)
        text(86,929,'Fixed field of view',34,ice,True);text(757,929,'Center 16 × 16',34,ice,True)
        text(86,1010,'At 512 px, both integer radii reach one. Four central bins capture 88.71% of the energy.',35,muted)
    elif t<49:
        head('FREQUENCY MODULATION','Two gates exchange information')
        for i,(file,label) in enumerate([('spatial','Spatial gate'),('weightedLow','Weighted low'),('channel','Channel gate'),('weightedHigh','Weighted high')]):
            x=86+446*i
            if i!=2:tile('study/'+city+'/'+file+'.png',x,318,410,410)
            else:
                rect(x,318,410,410,'#102a41')
                for k,v in enumerate(gate['channel']):
                    h=max(1,round(399*v*ease((t-43)/2)))
                    rect(x+12+4*k,728-h,3,h,mint if k%2 else blue)
            text(x,786,label,40,ice,True)
        text(86,899,'High-band features weight locations in the low branch.',42,mint)
        text(86,969,'Low-band features weight 96 channels in the high branch.',42,mint)
    elif t<55:
        head('STRESS TEST   /   LOL-v1','Noise can defeat low-light enhancement')
        for j,(path,lab) in enumerate([('0/output','No extra noise'),('25/input','Added noise, σ = 25'),('25/output','Restored with noise')]):
            tile('trace/enhance-669-'+path+'.png',86+590*j,303,568,384)
            text(86+590*j,741,lab,37,ice,True)
        text(86,872,'23.00 → 7.74 dB',70,mint,True)
        text(86,968,'Mean output PSNR across all 15 images. The same model struggles to brighten the noisy lanes.',34,muted)
    else:
        head('ADAIR-5D   /   RESULTS','How closely did we reproduce the paper?')
        for i,(x,n,l) in enumerate([(86,'293','test pairs'),(681,'1,014','instrumented runs'),(1276,'3,042','recorded masks')]):
            text(x,391,n,128,mint,True);text(x,508,l,43,ice)
        text(86,678,'The largest PSNR gap on the full sets is approximately 0.02 dB.',52,ice,True)
        text(86,766,'Full sets: LOL-v1, BSD68 and Rain100L. Subsets: SOTS-Outdoor and GoPro.',39,muted)
        text(86,930,'qtfyreg23.github.io/AdaIR-Project/',47,mint,True)
        text(1835,934,'Cui et al.   /   ICLR 2025',32,muted,False,'rm')
    if 49<=t<55:rect(86+590*min(2,int((t-49)/2)),687,568,6,mint)
    rect(0,1073,int(t*32)+1,7,mint)
    return im
times=[1.8,6,11,16,21,26,32,40,46,52,57]
for i,t in enumerate(times):
    f=frame(t)
    if i==0:f.save(site/'film-cover.jpg',quality=93)
    f.resize((640,360)).save(out/f'frame{i}.png')
if '--proof' not in sys.argv:
    proc=subprocess.Popen([ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r',str(fps),'-i','-','-c:v','libx264','-threads','6','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','-g','48','-an',str(site/'adair.mp4')],stdin=subprocess.PIPE)
    for i in range(60*fps):proc.stdin.write(frame(i/fps).tobytes())
    proc.stdin.close()
    assert proc.wait()==0
    print((site/'adair.mp4').stat().st_size)
