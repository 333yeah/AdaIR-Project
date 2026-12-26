const $=id=>document.getElementById(id);
const names={scale:'Resolution probe',denoise_25:'Gaussian noise',derain:'Rain + noise',dehaze:'Haze + noise',enhance:'Low light + noise',deblur:'Motion blur'};
const sets={denoise_25:'BSD68',derain:'Rain100L',dehaze:'SOTS-Outdoor',enhance:'LOL-v1',deblur:'GoPro'};
const cases=DATA.cases;
const options=(el,items)=>el.replaceChildren(...items.map(([k,v])=>new Option(v,k)));
const levels=d=>d.size??d.sigma;
function buttons(id,values,chosen,cb){
  $(id).replaceChildren(...values.map(([k,v])=>{
    const b=document.createElement('button');b.textContent=v;
    if(chosen!==null)b.setAttribute('aria-pressed',String(chosen===k));
    b.onclick=()=>cb(k);return b;
  }));
}
let current,layer=3,freq,gray,reference=false,metric='db',chosen=25;
const fixed=(v,n=2)=>v==null?'∞':v.toFixed(n);
function split(){
  const x=$('split').value;
  $('input').style.clipPath='inset(0 '+(100-x)+'% 0 0)';$('line').style.left=x+'%';
}
$('split').oninput=split;
$('ref').onclick=()=>{reference=!reference;compare()};
function compare(){
  const root='trace/'+current.scene+'/';
  $('input').src=root+(reference?'target':'input')+'.png';
  $('before').textContent=reference?'Reference':'Input';
  $('ref').textContent=reference?'Compare with input':'Compare with reference';
  $('ref').hidden=current.task==='scale';
  $('output').src=root+'output.png';
  const {w,h}=current.layers[2];
  const box=document.querySelector('.compare');
  box.style.aspectRatio=w+'/'+h;box.style.width=Math.min(760,510*w/h)+'px';
  split();
}
function showTask(task,id,level){
  $('task').value=task;
  const all=cases.filter(d=>d.task===task),ids=[...new Set(all.map(d=>d.id))];
  options($('scene'),ids.map(k=>[k,sceneTitle(k)]));$('scene').value=id??ids[0];
  const matches=all.filter(d=>d.id===$('scene').value).sort((a,b)=>levels(a)-levels(b));
  current=matches.find(d=>levels(d)===(level??(task==='scale'?768:25)))||matches[0];
  $('param').textContent=task==='scale'?'Side length (px)':task==='deblur'?'Native input':'Added σ';
  buttons('levels',task==='deblur'?[]:matches.map(d=>[levels(d),levels(d)]),levels(current),n=>showTask(task,current.id,n));
  buttons('traceLevels',task==='deblur'?[]:matches.map(d=>[levels(d),task==='scale'?d.size+' px':'σ '+d.sigma]),levels(current),n=>showTask(task,current.id,n));
  reference=false;compare();
  const {w,h}=current.layers[2];
  $('sample').textContent=(sets[task]||'Resized center crop')+'  ·  '+2*w+' × '+2*h;
  $('score').textContent=task==='scale'?'Fixed field of view · Lanczos resampling · no benchmark score':
    'AdaIR   /   '+fixed(current.db)+' dB   ·   '+fixed(current.ssim,4)+' SSIM';
  trace();
  loadPixels(current.scene);
}
function trace(){
  buttons('stage',[1,2,3].map(i=>[i,'AFLB '+i]),layer,i=>{layer=i;trace()});
  const d=current.layers[layer-1];
  for(const k of ['spectrum','high','low'])$(k).src='trace/'+current.scene+'/'+layer+'/'+k+'.png';
  $('native').href='trace/'+current.scene+'/'+layer+'/mask.png';
  $('probe').textContent=current.task==='scale'?'Same field, different sampling. At 256 pixels all three masks were empty. At 512 and 768 pixels only AFLB 3 selected a 2 × 2 patch. This held for both scenes.':'An empty guide can still yield a nonzero attention output. A zero query averages the value channels within each head. See the four-image check below.';
  $('pair').textContent=current.id==='227092'?'Same vase · switch to rain':'View vase · Gaussian noise';
  const ctx=$('mask').getContext('2d');
  ctx.fillStyle='#233640';ctx.fillRect(0,0,256,256);
  d.center.forEach((v,i)=>{ctx.fillStyle=v?'#fff':'#091620';ctx.fillRect(i%16*16,Math.floor(i/16)*16,15,15)});
  $('dims').textContent='fre'+layer+'   /   '+d.channels+' channels × '+d.h+' rows × '+d.w+' columns    ·    1/'+[8,4,2][layer-1]+' input resolution';
  $('stats').innerHTML=[['Vertical factor α',fixed(d.alpha,5)],['Horizontal factor β',fixed(d.beta,5)],['Low bins / total',d.bins+' / '+(d.w*d.h)],['Low-band energy',fixed(100*d.energy)+'%']].map(([k,v])=>'<div>'+k+'<strong>'+v+'</strong></div>').join('');
  $('reading').textContent='Vertical radius '+d.rh+' · horizontal radius '+d.rw+'. '+(d.bins?'The rectangle covers '+(2*d.rh)+' rows and '+(2*d.rw)+' columns. A few central bins can carry most of the energy.':'An integer radius reached zero. The low guide is empty and the high guide receives the full spectrum. This describes the split before attention, not the final output.');
}
function paint(id,color){
  const c=$(id);c.width=c.height=N;
  const ctx=c.getContext('2d'),img=ctx.createImageData(N,N),p=img.data;
  for(let i=0;i<NN;i++){
    const v=color(i),j=i*4;
    if(typeof v==='number')p[j]=p[j+1]=p[j+2]=v;
    else {p[j]=v[0];p[j+1]=v[1];p[j+2]=v[2]}
    p[j+3]=255;
  }
  ctx.putImageData(img,0,0);
}
function filter(){
  if(!freq)return;
  const rx=+$('rx').value,ry=+$('ry').value;
  $('rxv').value=rx;$('ryv').value=ry;
  const {low,high,share,mask,mag}=decompose(freq,rx,ry);
  paint('lf',i=>low[i]);paint('hf',i=>128+high[i]*3);
  paint('mag',i=>{
    const v=mag[i]*53;
    return mask[i]?[v*.6,50+v*1.4,40+v]:[v*.85,v,v*1.1];
  });
  let error=0;
  for(let i=0;i<NN;i++)error=Math.max(error,Math.abs(gray[i]-low[i]-high[i]));
  $('energy').textContent='Low '+fixed(100*share)+'%   /   High '+fixed(100*(1-share))+'% of energy';
  $('err').textContent='Max |input − low − high| = '+error.toExponential(2);
}
for(const k of ['rx','ry'])$(k).oninput=filter;
buttons('presets',[[0,'DC only'],[16,'Reset'],[128,'All bins']],null,n=>{$('rx').value=$('ry').value=n;filter()});
const series=DATA.summary.filter(d=>d.task==='denoise_25').sort((a,b)=>a.sigma-b.sigma);
function chart(){
  buttons('metric',[['db','PSNR (dB)'],['ssim','SSIM']],metric,m=>{metric=m;chart()});
  const top=metric==='db'?40:1;
  const x=s=>55+s*9.4,y=v=>238-210*v/top;
  let html='';
  for(let i=0;i<=4;i++){
    const v=i*top/4;
    html+='<path d="M55 '+y(v)+'H760" stroke="#d3ded9"/><text x="46" text-anchor="end" y="'+(y(v)+5)+'">'+v+'</text>';
  }
  for(const r of series)html+='<text x="'+x(r.sigma)+'" text-anchor="middle" y="264">'+r.sigma+'</text>';
  html+='<text x="782" y="264">σ</text>';
  for(const [key,col] of [['input_'+metric,'#b46730'],[metric,'#007865']]){
    const pts=series.filter(d=>d[key]!=null);
    html+='<polyline points="'+pts.map(r=>x(r.sigma)+','+y(r[key])).join(' ')+'" fill="none" stroke="'+col+'" stroke-width="3"/>';
    for(const r of pts)html+='<circle cx="'+x(r.sigma)+'" cy="'+y(r[key])+'" r="'+(r.sigma===chosen?7:4)+'" fill="'+col+'"><title>σ '+r.sigma+' · '+fixed(r[key],4)+'</title></circle>';
  }
  $('chart').innerHTML=html;
  buttons('chartLevels',series.map(d=>[d.sigma,'σ '+d.sigma]),chosen,s=>{chosen=s;chart();noisePreview()});
  const d=series.find(r=>r.sigma===chosen)||series[0];
  $('chartText').textContent='σ '+d.sigma+'    /    '+fixed(d['input_'+metric],metric==='db'?2:4)+' → '+fixed(d[metric],metric==='db'?2:4)+(metric==='db'?' dB':' SSIM');
}
options($('task'),Object.entries(names).filter(([k])=>cases.some(d=>d.task===k)));
$('task').onchange=()=>showTask($('task').value);
$('scene').onchange=()=>showTask($('task').value,$('scene').value,levels(current));
for(const d of DATA.summary.filter(d=>['derain','dehaze','enhance'].includes(d.task))){
  const tr=$('mixed').insertRow();
  tr.innerHTML='<td><button>'+sets[d.task]+' ↗</button></td>'+[d.n,d.sigma,fixed(d.db),fixed(d.ssim,4),d.sigma?fixed(d.delta_vs_sigma0):'—'].map(x=>'<td>'+x+'</td>').join('');
  tr.onclick=()=>{showTask(d.task,null,d.sigma);document.getElementById('explorer').scrollIntoView()};
}
$('pair').onclick=()=>{if(current.id==='227092')showTask('derain','rain-050',0);else showTask('denoise_25','227092',25);document.getElementById('explorer').scrollIntoView()};
$('size').onclick=()=>{layer=3;showTask('scale','0073_0.8_0.16',768);document.getElementById('explorer').scrollIntoView()};
const drops=DATA.summary.filter(d=>d.sigma===25&&['enhance','dehaze','derain'].includes(d.task)).sort((a,b)=>a.delta_vs_sigma0-b.delta_vs_sigma0);
function example(task){
  const ids={derain:'rain-078',enhance:'669',dehaze:'0073_0.8_0.16'};
  const labels={derain:'Rain',enhance:'Low light',dehaze:'Haze'};
  const inputs=cases.filter(d=>d.task===task&&d.id===ids[task]);
  if(!inputs.length)return;
  buttons('examples',Object.entries(labels),task,example);
  const control=inputs.find(d=>d.sigma===0),mixed=inputs.find(d=>d.sigma===25);
  $('stress').replaceChildren();
  for(const [sample,key,caption] of [[control,'output','Restored · no added noise'],[mixed,'input','Input · added σ 25'],[mixed,'output','Restored · added σ 25']]){
    const f=document.createElement('figure');
    f.innerHTML='<img loading="lazy" src="trace/'+sample.scene+'/'+key+'.png" alt="'+caption+'"><figcaption>'+caption+'</figcaption>';
    $('stress').append(f);
  }
  $('stressCaption').textContent=sets[task]+' / '+ids[task]+'    ·    Restored PSNR '+fixed(control.db)+' → '+fixed(mixed.db)+' dB. '+({derain:'Rain streaks remain visible in the noisy case.',enhance:'The lanes stay dark after restoration when noise is added.',dehaze:'Compare the shadows and the edges of the towers.'})[task];
}
example('derain');
if(drops.length===3)$('finding').textContent='With σ = 25 added, '+sets[drops[0].task]+' had the largest mean PSNR drop ('+fixed(-drops[0].delta_vs_sigma0)+' dB). These sets differ in content and capture conditions, so the comparison describes these samples only.';
chart();
