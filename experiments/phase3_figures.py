"""Export standalone comparison sheets and an SVG for the report."""
from pathlib import Path
import csv,json
from PIL import Image,ImageDraw,ImageFont
base=Path(__file__).resolve().parents[1]/'results/phase3'
web=base/'lab'
fig=base/'figures'
fig.mkdir(exist_ok=True)
rows=list(csv.DictReader((base/'summary.csv').open(encoding='utf-8-sig')))
def font(n,b=False):
    return ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib' if b else 'segoeui')+'.ttf',n)
for task,key,values,title in [
    ('derain','rain-078',[0,25,50],'Rain100L   /   Rain and added noise'),
    ('denoise_25','143090',[15,25,50,75],'BSD68   /   Increasing noise strength'),
    ('enhance','669',[0,25],'LOL-v1   /   Low light and added noise'),
    ('dehaze','0073_0.8_0.16',[0,25],'SOTS-Outdoor   /   Haze and added noise')]:
    tile=420
    canvas=Image.new('RGB',(64+len(values)*(tile+12),800),'#0b202b')
    dr=ImageDraw.Draw(canvas)
    dr.text((32,18),title,font=font(30,True),fill='white')
    dr.text((32,67),'TOP    Degraded input                  BOTTOM    AdaIR-5D output                  RGB metrics',font=font(17),fill='#92eacb')
    for j,s in enumerate(values):
        x=32+j*(tile+12)
        scene=f'{task}-{key}-{s}'
        r=json.loads((base/'records'/(scene+'.json')).read_text())
        dr.text((x,111),f'Added σ = {s}',font=font(20,True))
        for i,k in enumerate(['input','output']):
            im=Image.open(web/'trace'/scene/(k+'.png'))
            im.thumbnail((tile,280))
            canvas.paste(im,(x+(tile-im.width)//2,155+i*294+(280-im.height)//2))
        dr.text((x,750),f"{r['db']:.2f} dB    /    SSIM {r['ssim']:.4f}",font=font(20,True),fill='#92eacb')
    canvas.save(fig/(task+'.png'))
def txt(x,y,s,size=18,col='#102936',align='start'):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{col}" text-anchor="{align}">{s}</text>'
svg='<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="600" viewBox="0 0 1260 600"><rect width="1260" height="600" fill="white"/><g font-family="Segoe UI,Arial">'
svg+=txt(45,48,'AdaIR-5D   /   Controlled noise sweep',31)+txt(45,82,'BSD68  ·  68 images per level  ·  mean RGB scores  ·  one fixed noise draw per image',18)
svg+=txt(984,50,'● Input',19,'#ad5324')+txt(1105,50,'● Restored',19,'#007865')
for j,(field,top,label) in enumerate([('db',40,'PSNR (dB)'),('ssim',1,'SSIM')]):
    left=82+j*610
    svg+=txt(left,140,label,22)
    y=lambda v:478-v/top*310
    for i in range(5):
        val=i*top/4
        yy=y(val)
        svg+=f'<path d="M{left} {yy}h510" stroke="#ccd8db"/>'+txt(left-12,yy+5,f'{val:g}',15,align='end')
    for prefix,c in [('input_','#ad5324'),('','#007865')]:
        points=[]
        for r in rows:
            if r['task']!='denoise_25':continue
            x=left+int(r['sigma'])*6.8
            if not prefix:svg+=txt(x,510,r['sigma'],16,align='middle')
            if not r[prefix+field]:continue
            yy=y(float(r[prefix+field]))
            points.append(f'{x},{yy}')
            svg+=f'<circle cx="{x}" cy="{yy}" r="5" fill="{c}"/>'
        svg+='<polyline points="'+' '.join(points)+'" stroke="'+c+'" stroke-width="3" fill="none"/>'
    svg+=txt(left+255,540,'Noise σ',16,align='middle')
svg+=txt(45,580,'At σ = 0 the input equals the reference, so its infinite PSNR is omitted.',16)+' </g></svg>'
(fig/'noise.svg').write_text(svg,encoding='utf8')
