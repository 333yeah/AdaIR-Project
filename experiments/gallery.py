"""Aggregate complete records only. Export an offline inspection page and web assets."""
import csv, json, shutil, statistics
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parents[1]/'results/phase2'
labels={'enhance':'LOL-v1 / Low light','denoise_25':'BSD68 / Denoising','derain':'Rain100L / Rain removal','dehaze':'SOTS-Outdoor / Dehazing','deblur':'GoPro / Motion deblurring'}
fields=['input_psnr_db','restored_psnr_db','gain_psnr_db','input_ssim','restored_ssim','gain_ssim']
rows=[]
summary=[]
picks=[]
custom=json.loads((root/'selection.json').read_text()) if (root/'selection.json').exists() else {}
def write(name,records):
    if not records:return
    with (root/name).open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=list(records[0]))
        w.writeheader()
        w.writerows(records)
def place(canvas,p,box):
    with Image.open(p) as im:
        x,y,w,h=box
        im.thumbnail((w,h))
        canvas.paste(im,(x+(w-im.width)//2,y+(h-im.height)//2))
for task,label in labels.items():
    group=[json.loads(p.read_text()) for p in sorted((root/task).glob('*/metrics.json'))]
    if not group:continue
    rows.extend(group)
    summary.append(dict(task=task,n=len(group),**{k:statistics.mean(r[k] for r in group) for k in fields},
                        median_ms=statistics.median(r['ms'] for r in group),
                        peak_MiB=max(r['peak_MiB'] for r in group),
                        both_improve=sum(r['gain_psnr_db']>0 and r['gain_ssim']>0 for r in group)))
    # Keep the JPEG preview below the format's height limit.
    cols=4 if len(group)>800 else 2
    sheet=Image.new('RGB',(420*cols,160*((len(group)+cols-1)//cols)),'#111c28')
    draw=ImageDraw.Draw(sheet)
    for i,r in enumerate(group):
        x,y=i%cols*420,i//cols*160
        for j,kind in enumerate(('input','restored')):
            place(sheet,root/task/r['id']/(kind+'.png'),(x+j*206,y,204,135))
        draw.text((x+6,y+136),f"{r['id']}  {r['restored_psnr_db']:.2f} dB  {r['restored_ssim']:.3f}  gain {r['gain_psnr_db']:+.2f}",font=ImageFont.load_default(size=14))
    sheet.save(root/(task+'.jpg'),quality=90)
    for id in custom.get(task,[]):
        r=next(x for x in group if x['id']==id)
        assets={}
        for kind in ('input','restored','target'):
            rel=f"assets/{task}/{id}/{kind}.png"
            path=root/'showcase'/rel
            path.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(root/task/id/(kind+'.png'),path)
            assets[kind]=rel
        picks.append(dict(**r,label=label,assets=assets))
write('metrics.csv',rows)
write('summary.csv',summary)
print(*summary,sep='\n')
if picks:
    page=root/'showcase'
    (page/'samples.json').write_text(json.dumps(picks,indent=2))
    html=Path(__file__).with_name('viewer.html').read_text(encoding='utf8')
    (page/'index.html').write_text(html.replace('SAMPLE_DATA',json.dumps(picks)),encoding='utf8')
    canvas=Image.new('RGB',(1200,310*len(custom)+65),'#0c1826')
    draw=ImageDraw.Draw(canvas)
    for i,t in enumerate(['Degraded input','AdaIR-5D','Clean reference']):
        draw.text((16+i*400,16),t,font=ImageFont.load_default(size=23),fill='#9ae7dc')
    for i,k in enumerate(custom):
        r=next(p for p in picks if p['task']==k)
        y=65+310*i
        draw.text((16,y),f"{r['label']}    |    {r['input_psnr_db']:.2f} to {r['restored_psnr_db']:.2f} dB",font=ImageFont.load_default(size=18))
        for j,v in enumerate(r['assets'].values()):
            place(canvas,page/v,(8+400*j,y+30,384,270))
    canvas.save(root/'overview.jpg',quality=94)
