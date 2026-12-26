(()=>{
const keys=Object.keys(GATES);
const titles=['Glass towers · 512 px','Bowling alley · 512 px','Vase · noise','Vase · rain','Clownfish · noise','Clownfish · rain'];
options($('walkScene'),keys.map((k,i)=>[k,titles[i]]));
let step=0,playing=false,timer;
const steps=['Project','Split','Attend','Modulate','Fuse'];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
function walk(n){
 step=n;
 clearTimeout(timer);
 const key=$('walkScene').value,gate=GATES[key],d=cases.find(r=>r.scene===key),m=d.layers[2];
 const dir='trace/'+key+'/',s='study/'+key+'/';
 const film=$('frames');
 const card=(title,path,caption)=>'<figure><div class="panel">'+(path.startsWith('<')?path:'<img loading="lazy" alt="'+title+'" src="'+path+'">')+'</div><figcaption>'+title+'<span>'+caption+'</span></figcaption></figure>';
 const mask=card('Learned mask','<canvas id="walkMask" width="160" height="160"></canvas>',m.bins+' of '+(m.w*m.h).toLocaleString('en-US')+' bins');
 const low=card('Low guide',dir+'3/low.png',m.bins?'Inverse FFT · center':'Empty mask · zero guide');
 const high=card('High guide',dir+'3/high.png','Inverse FFT · complement');
 const spec=card('Shifted spectrum',dir+'3/spectrum.png',m.w+' × '+m.h+' · '+m.channels+' channels');
 const attL=card('Low branch',s+'low.png','After cross-attention');
 const attH=card('High branch',s+'high.png','After cross-attention');
 const frames=[
 [card('Degraded RGB',dir+'input.png',titles[keys.indexOf(key)]),spec,mask],
 [spec,mask,low,high],
 [low,attL,high,attH],
 [card('Spatial gate',s+'spatial.png','From high · '+gate.spatial.map(v=>fixed(v)).join(' – ')),card('Weighted low',s+'weightedLow.png','Spatial weighting'),card('Channel gate','<div id="channels">'+gate.channel.map((v,i)=>'<span title="Channel '+(i+1)+' · '+fixed(v,4)+'" style="height:'+v*100+'%"></span>').join('')+'</div>','From low · 96 weights'),card('Weighted high',s+'weightedHigh.png','Channel weighting')],
 [card('Fused features',s+'fusion.png','Sum and 1 × 1 projection'),card('Decoder features',s+'decoder.png','Block 3 output'),card('Restored RGB',dir+'output.png','After final reconstruction')]
 ];
 const explain=[
 'AdaIR resizes the degraded input and projects it into 96 channels. The learned factors α = '+fixed(m.alpha,4)+' and β = '+fixed(m.beta,4)+' give integer radii of '+m.rh+' and '+m.rw+' bins. The mask is enlarged around the center.',
 'The center retains '+fixed(m.energy*100)+'% of spectral energy. The complementary region supplies the high guide. Both guides return to the spatial domain before attention.',
 m.bins?'Each guide queries decoder features. The low and high branches now contain information from the decoder, including textures absent from the guides.':'The low guide is zero here. Its zero query gives uniform attention, so the low branch still receives the mean of the decoder value channels within each head.',
 'The high branch selects where to weight the low branch. The low branch selects which high channels to weight. The bars show all 96 measured channel weights on a 0–1 scale.',
 'The two weighted branches are added and projected. Another cross-attention step updates the decoder. Subsequent refinement and a residual correction produce the final image.'
 ];
 buttons('methodSteps',steps.map((v,i)=>[i,(i+1)+' '+v]),n,walk);
 film.className='flow phase'+n;
 film.innerHTML=frames[n].join('');
 if($('walkMask')){
  const ctx=$('walkMask').getContext('2d');
  m.center.forEach((v,i)=>{ctx.fillStyle=v?'#a0ffdb':'#183347';ctx.fillRect(i%16*10,Math.floor(i/16)*10,9,9)});
 }
 $('stepText').textContent=explain[n];
 $('stepNext').textContent=n===4?'Start again ↺':'Next step →';
 $('toTrace').onclick=e=>{e.preventDefault();layer=3;showTask(d.task,d.id,levels(d));$('explorer').scrollIntoView()};
 $('playSteps').textContent=playing?'Ⅱ Pause':'▶ Play steps';
 $('playSteps').setAttribute('aria-pressed',playing);
 $('timeline').replaceChildren(document.createElement('span'));
 if(playing){
  $('timeline').firstChild.className='running';
  timer=setTimeout(()=>walk((n+1)%steps.length),6200);
 }
 if(!reduce.matches)film.querySelectorAll('figure').forEach((f,i)=>{
  f.animate([{opacity:.1,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:480,delay:(n===2||n===3?i%2:i)*320,fill:'backwards'});
 });
}
$('stepNext').onclick=()=>walk((step+1)%5);
$('walkScene').onchange=()=>walk(step);
$('playSteps').onclick=()=>{playing=!playing;walk(step)};
new IntersectionObserver(([e])=>{if(!e.isIntersecting&&playing){playing=false;walk(step)}}).observe($('frames'));
walk(0);

const choices=[...MATCHED].sort((a,b)=>Number(b.bsd==='227092')-Number(a.bsd==='227092'));
const pretty=id=>({'210088':'Clownfish','227092':'Ceramic vase'})[id]||'BSD68 '+id;
options($('matchScene'),choices.map((r,i)=>[r.bsd,(i+1)+' / '+choices.length+' · '+pretty(r.bsd)]));
let mode='wipe';
function splitPair(){
 $('matchGrid').style.setProperty('--cut',$('pairedWipe').value+'%');
}
function match(){
 const d=choices.find(x=>x.bsd===$('matchScene').value),dir='study/'+d.bsd+'/';
 buttons('pairMode',[['wipe','Compare'],['fft','Residual FFT'],['target','Reference']],mode,m=>{mode=m;match()});
 $('matchDivider').hidden=mode!=='wipe';
 $('matchGrid').innerHTML=['noise','rain'].map((task,i)=>{
  const label=i?'Rain100L · '+d.rain:'BSD68 · '+d.bsd+' · σ 25';
  const score=(k,n)=>['input','restored'].map(v=>fixed(d[task+'_'+v+'_'+k],n)).join(' → ');
  const path=mode==='fft'?task+'-fft':mode==='target'?'target':task+'-restored';
  return '<figure><figcaption>'+label+'</figcaption><div class="reveal"><img loading="lazy" alt="'+label+' '+mode+'" src="'+dir+path+'.png">'+(mode==='wipe'?'<img loading="lazy" class="raw" alt="Degraded frame" src="'+dir+task+'-input.png"><span></span><b>Input</b><b>AdaIR</b>':'')+'</div><p>'+score('psnr_db',2)+' dB &nbsp; / &nbsp; SSIM '+score('ssim',4)+'</p></figure>';
 }).join('');
 $('pairNote').textContent=mode==='fft'?'Spectrum of input minus clean target, averaged across RGB before the FFT. Each log magnitude is scaled to its own peak. Look for directional streaks in the rain spectrum. These are image residuals, not decoder features.':mode==='target'?'Both datasets share this exact clean RGB target. The readouts compare the degraded and restored images against it.':'Drag across either image or use the slider to reveal both inputs together. Metrics compare input → output for this scene.';
 const index=keys.findIndex(k=>k==='denoise_25-'+d.bsd+'-25');
 buttons('pairWalk',index<0?[]:[[index,'Trace noise ↑'],[index+1,'Trace rain ↑']],null,i=>{
  $('walkScene').value=keys[i];playing=false;walk(1);document.querySelector('.studio').scrollIntoView();
 });
 splitPair();
}
for(const [id,delta] of [['pairNext',1],['pairPrev',-1]])$(id).onclick=()=>{
 const el=$('matchScene');el.selectedIndex=(el.selectedIndex+delta+choices.length)%choices.length;match();
};
$('matchScene').onchange=match;$('pairedWipe').oninput=splitPair;
for(const task of ['noise','rain']){
 const row=$('matchedScores').insertRow();row.insertCell().textContent=task==='noise'?'Noise':'Rain';
 for(const k of ['psnr_db','ssim'])for(const v of ['input','restored']){
  const avg=choices.reduce((a,d)=>a+d[task+'_'+v+'_'+k],0)/choices.length;
  row.insertCell().textContent=fixed(avg,k==='ssim'?4:2);
 }
}
match();
function drag(el,fn){
 el.onpointerdown=e=>{if(e.button===0){el.setPointerCapture(e.pointerId);fn(e)}};
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))fn(e)};
}
drag($('matchGrid'),e=>{
 const el=e.target.closest('.reveal')||document.elementFromPoint(e.clientX,e.clientY)?.closest('.reveal');
 if(mode!=='wipe'||!el)return;
 const r=el.getBoundingClientRect();$('pairedWipe').value=100*(e.clientX-r.left)/r.width;splitPair();
});
const mag=$('mag');
mag.title='Drag to set the two radii';
drag(mag,e=>{
 const r=mag.getBoundingClientRect();
 $('rx').value=Math.round(Math.abs((e.clientX-r.left)/r.width-.5)*256);
 $('ry').value=Math.round(Math.abs((e.clientY-r.top)/r.height-.5)*256);
 filter();
});
const tips=document.createElement('p');tips.id='bandHint';$('energy').parentElement.after(tips);
const track=document.createElement('div');track.id='energyTrack';track.append(document.createElement('span'));$('energy').parentElement.before(track);
function energy(){
 const rx=+$('rx').value,ry=+$('ry').value;
 const percent=parseFloat($('energy').textContent.split(' ')[1]);
 track.firstChild.style.width=percent+'%';
 const ctx=mag.getContext('2d');ctx.strokeStyle='#fcffea';ctx.lineWidth=1.2;
 ctx.strokeRect(Math.max(.5,128-rx-.5),Math.max(.5,128-ry-.5),Math.min(255,2*rx+1),Math.min(255,2*ry+1));
 tips.textContent=rx===128&&ry===128?'All bins pass. The high band has no signal.':rx+ry===0?'Only the mean remains in the low band. All contrast moves to the high band.':rx===ry?'Expand the rectangle to bring finer textures back into the low band.':'Unequal radii preserve detail in one direction more than the other. Compare the edges in both bands.';
}
new MutationObserver(energy).observe($('energy'),{childList:true});
if(freq)filter();
buttons('presets',[[0,'Mean only'],[6,'Coarse shapes'],[16,'Reset'],[48,'Fine detail'],[128,'All bins']],null,n=>{$('rx').value=$('ry').value=n;filter()});
})();
