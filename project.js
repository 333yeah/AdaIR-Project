'use strict';
const labels={
 dehaze:['Dehazing','M3 5H16M7 10H22M3 15H17M11 20H21'],
 derain:['Deraining','M8 3L3 12M15 2L6 20M20 6L12 21M22 15L19 21'],
 denoise_25:['Denoising','M4 4h1M11 4h2M19 4h1M4 12h1M10 12h4M19 12h1M4 20h1M11 20h2M19 20h1'],
 deblur:['Deblurring','M12 5a7 7 0 1 0 1 0M7 8H3M6 12H1M7 16H3M13 8V16'],
 enhance:['Low light','M20 15A9 9 0 0 1 9 3A9 9 0 1 0 20 15Z']
};
const titles={dehaze:['Glass towers','Flower garden','Lakeshore','City traffic','Tree-lined path'],enhance:['Bowling alley','Bedroom','Kitchen shelves','Swimming pool','Control room'],denoise_25:['Twilight lake','Ceramic vase','Clownfish','Airplane','Desert crossing'],derain:['Savanna','Ceramic vase','Clownfish','Base camp','Race track'],deblur:['Park path','Town square','Courtyard','Storefront','Stone fence']};
let active='dehaze',slot=0,item,refMode=false,whole=false,zoomed=false,sweep=0,point=[.5,.5];
const screenBox=$('screen'), area=$('stageImg'),wipe=$('wipe');
const group=t=>SAMPLES.filter(d=>d.task===t);
function sceneTitle(id){
 const r=SAMPLES.find(d=>d.id===id);
 return r?titles[r.task][group(r.task).indexOf(r)]+' · '+id:id;
}
const patches=Object.create(null);
function loadPixels(key){
 freq=null;
 function ready(){
   if(key!==current.scene)return;
   gray=Uint8Array.from(atob(patches[key]),c=>c.charCodeAt(0));
   freq=transform(gray);paint('gray',i=>gray[i]);filter();
 }
 if(patches[key])return ready();
 const s=document.createElement('script');
 s.src='trace/'+key+'/pixels.js';s.onload=ready;s.onerror=()=>{$('err').textContent='Could not load this crop. Select another scene.'};
 document.body.appendChild(s);
}
function move(){
 const v=wipe.value/10;
 $('inputClip').style.clipPath='inset(0 '+(100-v)+'% 0 0)';
 $('bar').style.left=v+'%';
}
function stop(){
 cancelAnimationFrame(sweep);sweep=0;$('auto').textContent='▶ Sweep';
}
function crop(){
 const rect=area.getBoundingClientRect(),w=item.width,h=item.height;
 const f=(whole||screenBox.classList.contains('large')?Math.min:Math.max)(rect.width/w,rect.height/h);
 const center=point.map((t,i)=>.5+(t-.5)*(i?rect.height/h:rect.width/w)/f);
 document.querySelectorAll('.crops figure div').forEach(el=>{
   const offsets=center.map((t,i)=>{let size=i?h:w;return Math.max(0,Math.min(100,(size*t-64)/(size-128)*100))});
   el.style.backgroundPosition=offsets.join('% ')+'%';
 });
}
function focusAt(x,y){
 point=[x,y];area.style.setProperty('--px',x*100+'%');area.style.setProperty('--py',y*100+'%');
 if(!$('patches').hidden)crop();
}
area.addEventListener('pointermove',e=>{
 const r=area.getBoundingClientRect();focusAt((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
});
wipe.oninput=()=>{stop();move()};
wipe.onpointerdown=stop;
$('auto').onclick=()=>{
 if(sweep)return stop();
 $('auto').textContent='Ⅱ Pause';const start=performance.now();
 function frame(t){wipe.value=500+485*Math.sin((t-start)/950);move();sweep=requestAnimationFrame(frame)}
 sweep=requestAnimationFrame(frame);
};
function swap(){
 $('degraded').src=item.assets[refMode?'target':'input'];
 $('degraded').alt=refMode?'Ground truth':'Degraded image';
 $('leftTag').textContent=refMode?'Ground truth':'Input';
 $('truth').setAttribute('aria-pressed',refMode);
}
$('truth').onclick=()=>{refMode=!refMode;swap()};
function fit(){
 area.classList.toggle('fit',whole);
 $('fit').textContent=whole?'Fill frame':'Full image';
 area.classList.toggle('zoom',zoomed);
 $('zoom').setAttribute('aria-pressed',zoomed);
 crop();
}
$('zoom').onclick=()=>{zoomed=!zoomed;fit()};
$('fit').onclick=()=>{whole=!whole;fit()};
function expand(){
 const open=screenBox.classList.toggle('large');
 document.body.classList.toggle('locked',open);
 $('expand').setAttribute('aria-label',open?'Close expanded view':'Expand comparison');
 $('expand').title=open?'Close expanded view (Esc)':'Expand comparison';
 $('expand').setAttribute('aria-label',$('expand').title);
 $('fit').hidden=open;
 $('expand').querySelector('path').setAttribute('d',open?'M5 5L19 19M5 19L19 5':'M4 10V4H10M14 4H20V10M20 14V20H14M4 14V20H10');
 if(!open)stop();fit();
}
$('expand').onclick=expand;
function display(t,i){
 stop();active=t;const samples=group(t);slot=(i+samples.length)%samples.length;item=samples[slot];
 refMode=false;whole=item.height>item.width;zoomed=false;
 $('cleaned').src=item.assets.restored;swap();fit();wipe.value=475;move();focusAt(.5,.5);
 $('num').textContent='0'+(slot+1)+' / 05';
 $('origin').textContent=sets[t]+'   /   '+item.id+(t==='denoise_25'?'   ·   σ 25':'');
 $('subject').textContent=titles[t][slot];
 $('quality').innerHTML='<div><label>PSNR · dB</label><strong>'+fixed(item.input_psnr_db)+' → '+fixed(item.restored_psnr_db)+'</strong></div><div><label>SSIM</label><strong>'+fixed(item.input_ssim,4)+' → '+fixed(item.restored_ssim,4)+'</strong></div>';
 $('follow').textContent=cases.some(c=>c.id===item.id)?'Inspect this scene in the lab ↗':'Explore '+labels[t][0].toLowerCase()+' traces ↗';
 $('film').replaceChildren(...samples.map((d,j)=>{
   const b=document.createElement('button');b.title=titles[t][j];b.setAttribute('aria-pressed',slot===j);
   const img=new Image();img.src=d.thumb;img.alt=titles[t][j];b.append(img);b.onclick=()=>{display(t,j);$('film').children[j].focus({preventScroll:true})};return b;
 }));
 [...$('tasks').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.task===t));
 document.querySelectorAll('.crops figure div').forEach((el,j)=>{
   el.style.backgroundImage='url("'+item.assets[['input','restored','target'][j]]+'")';
   el.style.backgroundSize=item.width/128*100+'% '+item.height/128*100+'%';
 });
}
$('detailsToggle').onclick=()=>{
 const open=$('patches').hidden;$('patches').hidden=!open;
 $('detailsToggle').textContent=open?'Hide crops −':'Compare crops ＋';
 $('detailsToggle').setAttribute('aria-expanded',open);crop();
};
for(const [k,[name,d]] of Object.entries(labels)){
 const b=document.createElement('button');b.dataset.task=k;b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'+name;b.onclick=()=>display(k,0);$('tasks').append(b);
}
$('prev').onclick=()=>display(active,slot-1);
$('next').onclick=()=>display(active,slot+1);
$('follow').onclick=()=>{
 const match=cases.find(d=>d.id===item.id);
 layer=3;showTask(active,match?.id,active==='denoise_25'?25:0);
 $('explorer').scrollIntoView();
};
display(active,0);
const fftChoices=cases.filter(d=>d.task==='scale'?d.size===768:d.task==='denoise_25'?d.sigma===25:d.sigma===0);
options($('fftScene'),fftChoices.map(d=>[d.scene,(sets[d.task]||'Scale')+' · '+sceneTitle(d.id)]));
$('fftScene').onchange=()=>{const d=cases.find(c=>c.scene===$('fftScene').value);showTask(d.task,d.id,levels(d))};
function syncFFT(){
 if(!fftChoices.some(d=>d.scene===current.scene)){
   $('fftScene').querySelector('[data-current]')?.remove();
   const o=new Option(sceneTitle(current.id)+' · '+(current.size?current.size+' px':'σ '+current.sigma),current.scene);
   o.dataset.current='true';$('fftScene').append(o);
 }
 $('fftScene').value=current.scene;
}
new MutationObserver(syncFFT).observe($('score'),{childList:true});
const watch=new IntersectionObserver(entries=>{
 if(entries.some(e=>e.isIntersecting)){if(!current)showTask('scale','0073_0.8_0.16',768);watch.disconnect()}
},{rootMargin:'600px'});
for(const id of ['lab','fft','traces'])watch.observe($(id));
function benchmark(key){
 buttons('tableMode',[['psnr','PSNR ↑'],['ssim','SSIM ↑'],['time','GPU cost']],key,benchmark);
 const speed=key==='time',ps=key==='psnr',k=ps?'psnr_db':'ssim',n=ps?2:4;
 $('bench').tHead.innerHTML='<tr><th>Task</th><th>Dataset</th><th>Pairs</th>'+(speed?'<th>Median ms</th><th>Peak MiB</th>':'<th>Input</th><th>AdaIR-5D</th><th>Gain</th>')+'</tr>';
 $('bench').tBodies[0].replaceChildren();
 for(const row of EVALS){
  const d=Object.fromEntries(Object.entries(row).map(([k,v])=>[k,k==='task'?v:Number(v)]));
  const tr=$('bench').tBodies[0].insertRow();
  tr.innerHTML='<td><button>'+labels[d.task][0]+' ↗</button></td><td>'+sets[d.task]+'</td><td>'+d.n+'</td>'+(speed?'<td>'+fixed(d.median_ms,1)+'</td><td>'+fixed(d.peak_MiB,0)+'</td>':'<td>'+fixed(d['input_'+k],n)+'</td><td><strong>'+fixed(d['restored_'+k],n)+'</strong></td><td class="gain">+'+fixed(d['gain_'+k],n)+'</td>');
  tr.querySelector('button').onclick=()=>{display(d.task,0);$('demo').scrollIntoView()};
 }
}
benchmark('psnr');
function failure(i){
 buttons('failureTabs',FAILURES.map((r,j)=>[j,r.id]),i,failure);
 const row=FAILURES[i];$('failure').innerHTML=['input','restored','target'].map((k,j)=>'<figure><img loading="lazy" src="limits/'+row.id+'/'+k+'.png" alt="'+k+'"><figcaption>'+['Input','AdaIR-5D','Ground truth'][j]+'</figcaption></figure>').join('');
 $('failureText').textContent='PSNR '+fixed(+row.input_psnr_db)+' → '+fixed(+row.restored_psnr_db)+' dB   ·   SSIM '+fixed(+row.input_ssim,4)+' → '+fixed(+row.restored_ssim,4);
}
failure(0);
$('copy').onclick=async()=>{
 const val=$('bib').textContent;
 try{await navigator.clipboard.writeText(val);$('copy').textContent='Copied ✓'}catch{
 const s=window.getSelection();s.selectAllChildren($('bib'));$('copy').textContent=document.execCommand('copy')?'Copied ✓':'Select and copy';
 }
 setTimeout(()=>$('copy').textContent='Copy BibTeX',1800)
};
function menu(open){$('nav').classList.toggle('open',open);$('menu').setAttribute('aria-expanded',open)}
$('menu').onclick=()=>menu(!$('nav').classList.contains('open'));
$('nav').onclick=()=>menu(false);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){menu(false);if(screenBox.classList.contains('large'))expand()}
 if(screenBox.classList.contains('large')&&e.target!==wipe){
 if(e.key==='ArrowRight')$('next').click();if(e.key==='ArrowLeft')$('prev').click();
 }
});
const links=[...document.querySelectorAll('nav a')];
function navigate(){
 const activeLink=innerHeight+scrollY>=document.documentElement.scrollHeight-2?links.at(-1):links.filter(l=>document.querySelector(l.hash).getBoundingClientRect().top<=140).pop();
 links.forEach(l=>l.classList.toggle('active',l===activeLink));
}
window.addEventListener('scroll',navigate,{passive:true});navigate();
const examplesBSD=cases.filter(d=>d.task==='denoise_25'&&d.sigma===25);
options($('noisyScene'),examplesBSD.map(d=>[d.id,sceneTitle(d.id)]));
function noisePreview(){
 const c=cases.find(d=>d.task==='denoise_25'&&d.id===$('noisyScene').value&&d.sigma===chosen);
 $('noisePreview').innerHTML=['input','output','target'].map((k,j)=>{
  const text=['Input · σ '+chosen,'AdaIR-5D · '+fixed(c.db)+' dB','Ground truth'][j];
  return '<figure><img loading="lazy" alt="'+text+'" src="trace/'+c.scene+'/'+k+'.png"><figcaption>'+text+'</figcaption></figure>';
 }).join('');
 $('inspectNoise').onclick=()=>{showTask(c.task,c.id,chosen);$('explorer').scrollIntoView()};
}
$('noisyScene').onchange=noisePreview;
$('chart').onclick=e=>{
 const dot=e.target.closest('circle');
 if(dot){
  chosen=Math.round((Number(dot.getAttribute('cx'))-55)/9.4);
  chart();noisePreview();
 }
};
noisePreview();
