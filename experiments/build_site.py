"""Build a portable English project page from the verified experiment exports."""
from pathlib import Path
import csv, json, shutil
from PIL import Image
from export_scores import export_scores
R=Path(__file__).resolve().parents[1]
P=R/'results/phase2'
L=R/'results/phase3/lab'
W=R
def cp(src,rel):
    dest=W/rel
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dest)
def put(path,s):
    (W/path).write_text(s,encoding='utf8')
def read(path):return path.read_text(encoding='utf8')
W.mkdir(exist_ok=True)
for name in ['architecture.svg','architecture.drawio','attention.csv','summary.csv','fft.js','style.css']:
    cp(L/name,name)
for file,rel in [(P/'summary.csv','evaluation.csv'),(P/'metrics.csv','per-image.csv'),(L.parent/'masks.csv','masks.csv'),(L.parent/'metrics.csv','conditions.csv')]:
    cp(file,rel)
export_scores()
samples=json.loads(read(P/'showcase/samples.json'))
for r in samples:
    for path in r['assets'].values():cp(P/'showcase'/path,path)
    r['thumb']='thumbs/'+r['task']+'-'+r['id']+'.webp'
    (W/'thumbs').mkdir(exist_ok=True)
    im=Image.open(W/r['assets']['restored'])
    im.thumbnail((250,160))
    im.save(W/r['thumb'],quality=86)
def rows(f):return list(csv.DictReader(f.open(encoding='utf-8-sig')))
# Keep the four illustrated examples separate from the full evaluation.
illustrated=[('derain', 'rain-024'), ('dehaze', '0022_0.8_0.08'), ('dehaze', '0093_0.8_0.08'), ('dehaze', '0337_0.8_0.08')]
fails=[]
for row in rows(P/'metrics.csv'):
    if min(float(row['gain_psnr_db']),float(row['gain_ssim']))>=0:continue
    if (row['task'],row['id']) not in illustrated:continue
    fails.append(row)
    for k in ['input','restored','target']:
        cp(P/row['task']/row['id']/(k+'.png'),'limits/'+row['id']+'/'+k+'.png')
put('samples.js','const SAMPLES='+json.dumps(samples)+';\nconst EVALS='+json.dumps(rows(P/'summary.csv'))+';\nconst FAILURES='+json.dumps(fails)+';')
data=json.loads(read(L/'data.js').split('=',1)[1][:-1])
for c in data['cases']:
    folder='trace/'+c['scene']+'/'
    for p in (L/folder).rglob('*.png'):cp(p,p.relative_to(L))
    put(folder+'pixels.js','patches['+json.dumps(c['scene'])+']="'+c.pop('gray')+'";')
put('data.js','const DATA='+json.dumps(data,separators=(',',':'))+';')
lab=read(L/'lab.js').replace('window.scrollTo(0,0)',"document.getElementById('explorer').scrollIntoView()")
lab=lab.replace('  gray=Uint8Array.from(atob(current.gray),c=>c.charCodeAt(0));\n  freq=transform(gray);paint(\'gray\',i=>gray[i]);filter();','  loadPixels(current.scene);')
lab=lab.replace('function filter(){','function filter(){\n  if(!freq)return;')
lab=lab.replace("showTask('scale','0073_0.8_0.16',768);chart();","chart();")
lab=lab.replace("options($('scene'),ids.map(k=>[k,k]))","options($('scene'),ids.map(k=>[k,sceneTitle(k)]))")
lab=lab.replace("chosen=s;chart();showTask('denoise_25',null,s);document.getElementById('explorer').scrollIntoView()", "chosen=s;chart();noisePreview()")
lab=lab.replace('<img src="trace/', '<img loading="lazy" src="trace/')
put('lab.js',lab)
html=read(L/'index.html')
detail=html[html.index('<div class="choices">'):html.index('<section id="method">')]
detail=detail.replace('<small>01 &nbsp; / &nbsp; RECORDED MODEL FEATURES</small>', '<small class="chapter" data-zh="12 / 解码器特征">12 &nbsp; / &nbsp; Decoder features</small>')
detail=detail.replace('<small>02 &nbsp; / &nbsp; INTERACTIVE SIGNAL EXPERIMENT</small>', '<small class="chapter" data-zh="13 / 傅里叶分析">13 &nbsp; / &nbsp; Fourier analysis</small>')
detail=detail.replace('<small>03 &nbsp; / &nbsp; SUPPLEMENTARY EXPERIMENTS</small>', '<small class="chapter" data-zh="09 / 鲁棒性研究">09 &nbsp; / &nbsp; Robustness study</small>')
detail=detail.replace('id="output"','id="output" loading="lazy"').replace('id="input"','id="input" loading="lazy"')
detail=detail.replace('Split a photograph into two bands','Separate structure from detail')
detail=detail.replace('The remaining plotted sets use all test images.', 'BSD68, Rain100L and LOL-v1 use their full test sets.')
detail=detail.replace('<div class="grid four">\n<figure><canvas id="gray"', '<div class="row fftSource"><label>Input for this experiment<select id="fftScene"></select></label><a href="#lab">View model trace ↑</a></div><div class="grid four">\n<figure><canvas id="gray"')
detail=detail.replace('<section id="traces">','</div></section>\n<section id="traces">')
detail=detail.replace('Select a noise level to inspect the restored scene above.', 'Select a noise level to compare the same photograph below. The curve shows dataset means.').replace('<h3>When degradations overlap</h3>', '''<div class="row"><label>BSD68 example<select id="noisyScene"></select></label><button id="inspectNoise">Inspect this input in the lab ↗</button></div>
<div class="triplet" id="noisePreview"></div>
<h3>When degradations overlap</h3>''')
detail=detail.replace('href="#lab">View model trace','href="#traces">View model trace').replace('<h3>When degradations overlap','<h3 id="overlap">When degradations overlap')
detail=detail.replace('FFT · retained in mint','Drag the spectrum to resize the mask')
header=read(R/'experiments/site.html')
masks=rows(L.parent/'masks.csv')
counts=''
for stage in '123':
    part=[d for d in masks if d['stage']==stage]
    n=sum(int(d['bins'])>0 for d in part)
    assert len(part)==1014 and n==(48 if stage=='3' else 0)
    counts+=f'<div>AFLB {stage}<meter min="0" max="{len(part)}" value="{n}"></meter><b>{n} / {len(part):,}</b></div>'
header=header.replace('<!--MASK_COUNTS-->',counts)
# The lab export ends with the stress tests. Place them before the mask study.
split = detail.index('<section id="tests">')
header = header.replace('<!--STRESS_TESTS-->', detail[split:].rstrip())
put('index.html', header.replace('<!--EXPERIMENTS-->', detail[:split].rstrip()))
print('Built',len(samples),'restoration triplets,',len(data['cases']),'trace cases and',len(fails),'limitations.')
