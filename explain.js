(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const num=(v,d=2)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const int=v=>Number(v).toLocaleString('en-US');
const signed=(v,d=3)=>Math.abs(v)<.5*10**-d?num(0,d):(v>0?'+':'−')+num(Math.abs(v),d);
// The paper's curves, block-specific gradients and mask estimates use separate data sources.
const TASKS=[
 ['enhance','Low light','低光','LOL-v1','#2569bd'],
 ['dehaze','Haze','雾','SOTS-Outdoor','#d54e24'],
 ['derain','Rain','雨','Rain100L','#008168'],
 ['deblur','Motion blur','运动模糊','GoPro','#ae7200'],
 ['denoise_25','Noise, σ = 25','噪声，σ = 25','BSD68','#b3498b']
];
const SETS=Object.fromEntries(TASKS.map(([task,,,set])=>[task,set]));
const TOTAL=Object.fromEntries(EVALS.map(row=>[row.task,Number(row.n)]));
const PAIRS=Object.values(TOTAL).reduce((a,b)=>a+b,0);
const BLOCKS=[1,2,3], K=128;
const t=(en,zh)=>document.documentElement.lang.startsWith('zh')?zh:en;
const originals=[...document.querySelectorAll('[data-zh]')].map(node=>[node,node.textContent]);
const redraw=[];
function translate(){
 for(const [node,en] of originals){
  const value=t(en,node.dataset.zh);
  if(value!==node.textContent)node.textContent=value;
 }
 redraw.forEach(fn=>fn());
}
function row(container,values,tag='td'){
 const tr=document.createElement('tr');
 for(const value of values){
  const cell=document.createElement(tag);
  if(value instanceof Node)cell.append(value);
  else cell.textContent=value;
  tr.append(cell);
 }
 container.append(tr);
}
function buttons(box,items,active,pick){
 box.replaceChildren(...items.map(([key,label])=>{
  const b=document.createElement('button');
  b.textContent=label;b.setAttribute('aria-pressed',String(key===active));
  b.onclick=()=>{
   for(const sibling of box.children)sibling.setAttribute('aria-pressed',String(sibling===b));
   pick(key);
  };
  return b;
 }));
}
function nice(lo,hi,count){
 const raw=(hi-lo||1)/count,mag=10**Math.floor(Math.log10(raw)),e=raw/mag;
 const step=(e>=7.5?10:e>=3.5?5:e>=1.5?2:1)*mag,out=[];
 for(let v=Math.floor(lo/step)*step;v<=Math.ceil(hi/step)*step+step/2;v+=step)out.push(+v.toFixed(10));
 return out;
}
function key(color){
 const k=document.createElement('span');
 k.className='key';k.style.background=color;
 return k;
}

// A line chart with a snapping crosshair and one tooltip for every series.
function lineChart(box,cfg){
 const tip=document.createElement('div');
 tip.className='tip';tip.hidden=true;
 let at=null,geom=null;
 function draw(){
  const W=Math.max(280,Math.round(box.clientWidth)),narrow=W<560,H=narrow?250:320;
  const m={l:59,r:19,t:16,b:48},X=cfg.x,n=X.length;
  const f=v=>cfg.log?Math.log(v):v,x0=cfg.log?f(X[0]):0,x1=f(X[n-1]);
  const sx=v=>m.l+(f(v)-x0)/(x1-x0)*(W-m.l-m.r);
  const all=cfg.series.flatMap(s=>s.values);
  const ticks=cfg.yTicks||nice(Math.min(...all),Math.max(...all),5),lo=ticks[0],hi=ticks.at(-1);
  const sy=v=>m.t+(hi-v)/(hi-lo)*(H-m.t-m.b);
  let s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+cfg.label+'"><g class="grid">';
  for(const t of ticks)s+='<line x1="'+m.l+'" x2="'+(W-m.r)+'" y1="'+sy(t)+'" y2="'+sy(t)+'"/>';
  s+='</g>';
  for(const t of ticks)s+='<text x="'+(m.l-8)+'" y="'+(sy(t)+4)+'" text-anchor="end">'+cfg.yFmt(t)+'</text>';
  for(const t of cfg.xTicks)s+='<text x="'+sx(t)+'" y="'+(H-m.b+18)+'" text-anchor="middle">'+cfg.xFmt(t)+'</text>';
  s+='<text class="axis" x="'+(m.l+W-m.r)/2+'" y="'+(H-8)+'" text-anchor="middle">'+cfg.xLabel+'</text>';
  s+='<text class="axis" transform="translate(13 '+(m.t+H-m.b)/2+') rotate(-90)" text-anchor="middle">'+cfg.yLabel+'</text>';
  for(const mk of cfg.marks||[]){
   const x=sx(mk.t),right=x>W*.6;
   s+='<line x1="'+x+'" x2="'+x+'" y1="'+m.t+'" y2="'+(H-m.b)+'" stroke="#8aa0b0" stroke-width="1"/>';
   s+='<text x="'+(right?x-6:x+6)+'" y="'+(m.t+12)+'" text-anchor="'+(right?'end':'start')+'" class="axis">'+mk.label+'</text>';
  }
  for(const se of cfg.series)
   s+='<polyline fill="none" stroke="'+se.color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="'+se.values.map((v,i)=>sx(X[i]).toFixed(1)+','+sy(v).toFixed(1)).join(' ')+'"/>';
  s+='<g class="hover" visibility="hidden"><line y1="'+m.t+'" y2="'+(H-m.b)+'" stroke="#41596b" stroke-width="1"/>';
  for(const se of cfg.series)s+='<circle r="4" fill="'+se.color+'" stroke="#fff" stroke-width="2"/>';
  s+='</g><rect x="'+m.l+'" y="'+m.t+'" width="'+(W-m.l-m.r)+'" height="'+(H-m.t-m.b)+'" fill="transparent" tabindex="0" aria-label="'+cfg.label+t('. Use arrow keys to read values.','，按方向键读数。')+'"/></svg>';
  box.innerHTML=s;box.append(tip);
  geom={W,H,m,sx,sy,svg:box.querySelector('svg')};
  const rect=geom.svg.querySelector('rect');
  rect.addEventListener('pointermove',e=>{
   const r=geom.svg.getBoundingClientRect(),px=(e.clientX-r.left)*W/r.width;
   let best=0;
   for(let i=1;i<n;i++)if(Math.abs(sx(X[i])-px)<Math.abs(sx(X[best])-px))best=i;
   show(best);
  });
  rect.addEventListener('pointerleave',hide);rect.addEventListener('blur',hide);
  rect.addEventListener('focus',()=>show(at??Math.round(n/4)));
  rect.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const step=e.shiftKey?10:1,i=at??0;
   show(e.key==='Home'?0:e.key==='End'?n-1:Math.max(0,Math.min(n-1,i+(e.key==='ArrowLeft'?-step:step))));
  });
  if(at!==null&&!tip.hidden)show(at);
 }
 function show(i){
  at=i;
  const {W,H,m,sx,sy,svg}=geom,x=sx(cfg.x[i]),g=svg.querySelector('.hover');
  g.setAttribute('visibility','visible');
  const line=g.querySelector('line');line.setAttribute('x1',x);line.setAttribute('x2',x);
  [...g.querySelectorAll('circle')].forEach((c,j)=>{c.setAttribute('cx',x);c.setAttribute('cy',sy(cfg.series[j].values[i]))});
  const head=document.createElement('p');head.textContent=cfg.tipTitle(cfg.x[i]);
  tip.replaceChildren(head,...cfg.series.map(se=>{
   const row=document.createElement('div'),name=document.createElement('span'),val=document.createElement('b');
   name.textContent=se.name;val.textContent=cfg.yFmt(se.values[i],true);
   row.append(key(se.color),name,val);return row;
  }));
  tip.hidden=false;
  const scale=svg.getBoundingClientRect().width/W,left=x*scale;
  const width=tip.offsetWidth;
  tip.style.transform='translate('+Math.round(Math.max(0,Math.min(box.clientWidth-width,left+width+18>box.clientWidth?left-width-14:left+14)))+'px,'+Math.round(m.t*scale+4)+'px)';
 }
 function hide(){
  tip.hidden=true;
  geom?.svg.querySelector('.hover')?.setAttribute('visibility','hidden');
 }
 new ResizeObserver(draw).observe(box);
 return{update(next){hide();Object.assign(cfg,next);draw()}};
}


// Figure 1. Count the loaded data independently from the main benchmark.
if(typeof SPECTRA!=='undefined'){
 const present=TASKS.filter(([task])=>SPECTRA.tasks[task]);
 const count=present.reduce((sum,[task])=>sum+SPECTRA.tasks[task].n,0);
 const full=TASKS.every(([task])=>SPECTRA.tasks[task]?.n===TOTAL[task]&&SPECTRA.tasks[task].source!=='showcase');
 const half=d=>d.half_energy<=SPECTRA.t[0]?'≤ '+SPECTRA.t[0]+'H':num(d.half_energy,3)+'H';
 let chart,energy=false;
 function renderPlot(){
  const series=present.map(([task,en,zh,,color])=>({name:t(en,zh),color,values:SPECTRA.tasks[task][energy?'energy':'curve']}));
  const label=energy?t('Share of residual energy','残差能量占比'):t('Mean log amplitude','平均对数幅度');
  const settings={
   label,yLabel:label,log:energy,x:SPECTRA.t,series,
   xLabel:t('Band size, fraction of each axis','中心频带的边长比例'),
   tipTitle:v=>t('Band height ','频带高度 ')+num(v,4)+'H',
   xTicks:energy?[.01,.03,.1,.3,1]:[0,.2,.4,.6,.8,1],
   xFmt:v=>v+'H',yFmt:(v,tip)=>energy?num(100*v,tip?1:0)+'%':num(v,1),
   yTicks:energy?[0,.25,.5,.75,1]:null,marks:[{t:2/K,label:'2H/k'}]
  };
  if(chart)chart.update(settings);
  else chart=lineChart(byId('fig1Plot'),settings);
  byId('fig1Note').textContent=(energy?t('The horizontal axis uses a log scale. ','横轴使用对数坐标。'):t('Each point averages log amplitude inside the band. ','每个点表示中心频带内的平均对数幅度。'))+
   t('The vertical line marks the paper’s upper bound at 2H/k, where k = 128.','竖线表示论文中的带宽上限 2H/k，k = 128。');
 }
 redraw.push(()=>{
  const coverage=byId('fig1Source');
  coverage.classList.toggle('pilot',!full);
  const status=document.createElement('strong');
  status.textContent=full?t('All '+int(count)+' pairs','全部 '+int(count)+' 对图像'):
    t('Subset · '+int(count)+' of '+int(PAIRS)+' pairs','子集 · '+int(count)+' / '+int(PAIRS)+' 对图像');
  coverage.replaceChildren(status);
  const motion=SPECTRA.tasks.deblur;
  if(motion)coverage.append(t('On '+int(motion.n)+' GoPro frames, the median half-energy bandwidth is '+half(motion)+'.',
    int(motion.n)+' 张 GoPro 图像的半能量带宽中位数为 '+half(motion)+'。'));
  buttons(byId('fig1Mode'),[[false,t('Log amplitude','对数幅度')],[true,t('Energy share','能量占比')]],energy,v=>{energy=v;renderPlot()});
  renderPlot();
  const table=byId('fig1Table'),head=document.createElement('thead'),body=document.createElement('tbody');
  row(head,[t('Degradation','退化'),t('Pairs','图像对'),t('Half-energy bandwidth','半能量带宽'),t('Log amplitude, center → full','对数幅度，中心 → 全图'),t('First below noise','首次低于噪声')],'th');
  table.replaceChildren(head,body);
  byId('fig1Thumbs').replaceChildren(...present.map(([task,en,zh,set,color])=>{
   const d=SPECTRA.tasks[task],name=t(en,zh);
   const fig=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');
   img.src='spectra/'+task+'.webp';img.loading='lazy';img.alt=name+t(' residual spectrum · ','残差频谱 · ')+set+' '+d.example;
   const label=document.createElement('b'),meta=document.createElement('span');
   label.textContent=name;meta.textContent=set+' · '+int(d.n)+' / '+int(TOTAL[task]);
   cap.append(key(color),label,meta);fig.append(img,cap);
   row(body,[name+' · '+set,int(d.n)+' / '+int(TOTAL[task]),half(d),
    num(d.curve[0],2)+' → '+num(d.curve.at(-1),2),d.crosses_noise?num(d.crosses_noise,3)+'H':'—']);
   return fig;
  }));
 });
}

// Feature map dimensions use the downsampling factor of each decoder block.
const SIZES=[[128,128],[480,320],[512,512],[1280,720]];
function radii(block,W,H){
 const scale=2**(4-block),h=H/scale,w=W/scale;
 const {alpha,beta}=AUDIT.factors[block],a=alpha.mean,be=beta.mean;
 const rh=Math.floor(Math.floor(h/K)*a),rw=Math.floor(Math.floor(w/K)*be);
 return{scale,h,w,a,be,rh,rw,bins:4*rh*rw};
}
if(typeof AUDIT!=='undefined'){
 const times=(...v)=>v.map(int).join(' × ');
 const shape={
  blocks:(W,H)=>BLOCKS.map(b=>{const r=radii(b,W,H);return 'AFLB '+b+' · '+times(48*r.scale,r.h,r.w)}).join(' / '),
  project:(W,H)=>'I '+times(3,H,W)+' → '+times(3,H/2,W/2)+' → P '+times(96,H/2,W/2),
  factors:()=>'GAP(P) 96 → W₁ 12 × 96 → W₂ 2 × 12 → α ≈ '+num(AUDIT.factors[3].alpha.mean,3)+', β ≈ '+num(AUDIT.factors[3].beta.mean,3),
  mask:(W,H)=>{const r=radii(3,W,H);return '⌊'+r.h+'/128⌋ = '+Math.floor(r.h/K)+', ⌊'+r.w+'/128⌋ = '+Math.floor(r.w/K)+' → r = ('+r.rh+', '+r.rw+') → '+int(r.bins)+' / '+int(r.h*r.w)},
  split:(W,H)=>'F '+times(96,H/2,W/2)+t(' complex → each band ',' 复数 → 每个频带 ')+times(96,H/2,W/2),
  mine:(W,H)=>t('Per head ','每个头 ')+'Q̄, K̄, V '+times(24,H/2*W/2)+' → 24 × 24 → '+t('each band ','每个频带 ')+times(96,H/2,W/2),
  modulate:(W,H)=>'H-L '+times(1,H/2,W/2)+' · L-H 96 × 1 × 1 · MLP 96 → 6 → 96 · Xₘ '+times(96,H/2,W/2),
  merge:(W,H)=>'γ, η 96 × 1 × 1 → Y '+times(96,H/2,W/2)
 };
 let selected=0;
 function size(key){
  selected=key;
  const [W,H]=SIZES[key];
  for(const node of document.querySelectorAll('[data-shape]'))node.textContent=shape[node.dataset.shape](W,H);
  const r=radii(3,W,H);
  byId('eqNote').textContent='AFLB 3 · '+t(r.bins+' estimated bins','预计保留 '+r.bins+' 个频点');
 }
 redraw.push(()=>{
  buttons(byId('eqSize'),SIZES.map(([W,H],i)=>[i,[t('Training','训练'),'BSD68',t('Square','方形'),'GoPro'][i]+' · '+times(W,H)]),selected,size);
  size(selected);
 });

 // Illustrate the central 16 × 16 window only. Numeric labels always give full counts.
 const wIn=byId('calcW'),hIn=byId('calcH');
 function render(){
  const valid=[wIn,hIn].every(node=>node.value!==''&&node.validity.valid);
  const W=Math.floor(+wIn.value/16)*16,H=Math.floor(+hIn.value/16)*16;
  const body=byId('radiusTable').tBodies[0],windows=byId('maskWindows');
  body.replaceChildren();windows.replaceChildren();
  byId('calcCrop').textContent=valid?t('Crop · ','裁剪后 ')+times(W,H):'—';
  for(const [i,b] of [...byId('radiusPresets').children].entries())
   b.setAttribute('aria-pressed',String(valid&&W===SIZES[i][0]&&H===SIZES[i][1]));
  if(!valid){
   byId('calcVerdict').textContent=t('Enter whole pixel sizes from 16 to 8,192.','请输入 16 至 8,192 之间的整数像素值。');
   return;
  }
  let open=0;
  for(const b of BLOCKS){
   const r=radii(b,W,H);
   const need=v=>r.scale*K*Math.ceil(1/v);
   row(body,['AFLB '+b,times(r.h,r.w),r.bins?times(2*r.rh,2*r.rw):t('Empty','空'),
    '⌊'+r.h+'/128⌋ × '+num(r.a,4)+' → '+r.rh,
    '⌊'+r.w+'/128⌋ × '+num(r.be,4)+' → '+r.rw,times(need(r.be),need(r.a))]);
   const panel=document.createElement('div'),grid=document.createElement('div'),label=document.createElement('b'),bins=document.createElement('span');
   grid.className='maskGrid';grid.setAttribute('aria-hidden','true');
   grid.style.setProperty('--bandW',Math.min(100,r.rw*12.5)+'%');
   grid.style.setProperty('--bandH',Math.min(100,r.rh*12.5)+'%');
   label.textContent='AFLB '+b;
   bins.textContent=t(int(r.bins)+' bins',int(r.bins)+' 个频点');
   panel.classList.toggle('hasBins',Boolean(r.bins));panel.append(label,grid,bins);windows.append(panel);
   if(r.bins)open++;
  }
  byId('calcVerdict').textContent=open?t(open+' of 3 masks '+(open===1?'is':'are')+' open','3 层中有 '+open+' 层的掩码开启'):t('All three masks are empty','三层掩码均为空');
 }
 wIn.oninput=hIn.oninput=render;
 redraw.push(()=>{
  const names=[t('Training','训练'),'BSD68','512 × 512','GoPro'];
  buttons(byId('radiusPresets'),names.map((name,i)=>[i,name]),null,i=>{
   const [W,H]=SIZES[i];wIn.value=W;hIn.value=H;render();
  });
  render();
 });

 // None means a disconnected path. A zero tensor can still come from a connected path.
 redraw.push(()=>{
  const roles=[
   ['rate_conv.0.weight',t('Mask predictor W₁','掩码预测 W₁')],
   ['rate_conv.2.weight',t('Mask predictor W₂','掩码预测 W₂')],
   ['channel_cross_h.q.weight',t('Low query, 1 × 1','低频查询，1 × 1')],
   ['channel_cross_h.q_dwconv.weight',t('Low query, depthwise','低频查询，逐通道')],
   ['channel_cross_h.temperature',t('Low query temperature τ','低频查询温度 τ')],
   ['conv.weight',t('Unused projection','未使用的投影')],
   ['score_gen.weight',t('Unused convolution','未使用的卷积')],
   ['score_gen.bias',t('Unused bias','未使用的偏置')]];
  const train=AUDIT.training,opened=AUDIT.opened;
  function status(run,name){
   const has=rows=>rows?.some(([n])=>n===name);
   if(has(run.missing))return t('Missing','缺失');
   if(has(run.zero))return t('Zero','全零');
   if(has(run.dead))return t('Missing or zero','缺失或全零');
   return t('Nonzero','非零');
  }
  const size=Object.fromEntries(train.dead),body=byId('deadTable').tBodies[0];
  body.replaceChildren();
  for(const [name,role] of roles){
   const code=document.createElement('code');code.textContent=name;
   const names=BLOCKS.map(b=>'fre'+b+'.'+name);
   const states=names.map(n=>status(train,n));
   row(body,[code,role,names.map(n=>int(size[n]||0)).join(' / '),
    new Set(states).size===1?states[0]:states.join(' / '),status(opened,name)]);
  }
  const message=train.missing&&train.zero?
   t(train.missing.length+' missing gradients · '+train.zero.length+' zero gradients',
    train.missing.length+' 个梯度缺失 · '+train.zero.length+' 个梯度全零'):
   t(train.dead.length+' missing or zero gradients',train.dead.length+' 个梯度缺失或全零');
  byId('deadTotal').textContent=message+' · '+t(int(train.dead_values)+' parameter values',int(train.dead_values)+' 个参数值');
  const groups=[['mask generator',t('Mask predictor','掩码预测层')],['never called',t('Unused layers','未使用层')],
   ['low-branch query',t('Low query','低频查询')],['trained control',t('Comparison','对照组')]];
  const fb=byId('forensicTable').tBodies[0];fb.replaceChildren();
  for(const [g,label] of groups){
   const part=AUDIT.tensors.filter(r=>r.group===g);
   const span=k=>{const v=part.map(r=>r[k]);return num(Math.min(...v),3)+'–'+num(Math.max(...v),3)};
   if(part.length)row(fb,[label,part.length,span('max_over_bound'),span('std_over_init')]);
  }
  const grid=byId('temps'),names=[['channel_cross_h',t('Low query','低频查询')],['channel_cross_l',t('High query','高频查询')],['channel_cross_agg',t('Merge','融合')]];
  grid.replaceChildren(...['','AFLB 1','AFLB 2','AFLB 3'].map(x=>{const b=document.createElement('b');b.textContent=x;return b}));
  for(const [k,label] of names){
   const b=document.createElement('b');b.textContent=label;grid.append(b);
   for(const heads of AUDIT.temperatures[k]){
    const cell=document.createElement('span');
    cell.textContent=heads.map(v=>k==='channel_cross_h'?num(v,6):num(v,3)).join('  ');
    if(k==='channel_cross_h')cell.className='same';
    grid.append(cell);
   }
  }
 });
}
// Recorded mask factors: a range per block on one axis.
if(typeof AUDIT!=='undefined'&&byId('factorPlot')){
 const box=byId('factorPlot'),tip=document.createElement('div');tip.className='tip';tip.hidden=true;
 const rows=[];
 for(const b of ['1','2','3'])for(const k of ['alpha','beta'])rows.push({label:'AFLB '+b+' · '+(k==='alpha'?'α':'β'),...AUDIT.factors[b][k]});
 function draw(){
  if(!box.clientWidth)return;
  tip.hidden=true;
  const W=Math.max(280,Math.round(box.clientWidth)),rowH=30,m={l:80,r:18,t:26,b:28},H=m.t+m.b+rowH*rows.length;
  const lo=.485,hi=.535,sx=v=>m.l+(v-lo)/(hi-lo)*(W-m.l-m.r);
  let s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+t('Recorded α and β per block','实测 α 和 β')+'"><g class="grid">';
  for(let v=.49;v<=.531;v+=.01)s+='<line x1="'+sx(v)+'" x2="'+sx(v)+'" y1="'+m.t+'" y2="'+(H-m.b)+'"/>';
  s+='</g>';
  for(let v=.49;v<=.531;v+=.01)s+='<text x="'+sx(v)+'" y="'+(H-m.b+18)+'" text-anchor="middle">'+num(v,2)+'</text>';
  s+='<line x1="'+sx(.5)+'" x2="'+sx(.5)+'" y1="'+(m.t-10)+'" y2="'+(H-m.b)+'" stroke="#41596b" stroke-width="1.5"/>';
  s+='<text class="axis" x="'+(sx(.5)+6)+'" y="'+(m.t-12)+'">0.5 = σ(0)</text>';
  rows.forEach((r,i)=>{
   const y=m.t+rowH*i+rowH/2;
   s+='<text x="'+(m.l-10)+'" y="'+(y+4)+'" text-anchor="end" class="axis">'+r.label+'</text>';
   s+='<rect x="'+sx(r.min)+'" y="'+(y-5)+'" width="'+Math.max(3,sx(r.max)-sx(r.min))+'" height="10" rx="4" fill="#00877a" fill-opacity=".35"/>';
   s+='<circle cx="'+sx(r.mean)+'" cy="'+y+'" r="5" fill="#00877a" stroke="#fff" stroke-width="2"/>';
   s+='<rect data-i="'+i+'" x="'+m.l+'" y="'+(y-rowH/2)+'" width="'+(W-m.l-m.r)+'" height="'+rowH+'" fill="transparent" tabindex="0" aria-label="'+r.label+': '+num(r.min,4)+' to '+num(r.max,4)+'"/>';
  });
  box.innerHTML=s+'</svg>';box.append(tip);
  const svg=box.querySelector('svg');
  for(const hit of svg.querySelectorAll('rect[data-i]')){
   const show=()=>{
    const r=rows[+hit.dataset.i],scale=svg.getBoundingClientRect().width/W;
    const head=document.createElement('p');head.textContent=r.label;
    const lines=[[t('Minimum','最小值'),num(r.min,4)],[t('Mean','均值'),num(r.mean,4)],[t('Maximum','最大值'),num(r.max,4)],[t('Above 0.5','高于 0.5'),int(r.above_half)+' / '+int(r.n)]].map(([a,b])=>{
     const d=document.createElement('div'),x=document.createElement('span'),v=document.createElement('b');
     x.textContent=a;v.textContent=b;d.append(document.createElement('span'),x,v);return d;
    });
    tip.replaceChildren(head,...lines);tip.hidden=false;
    const y=Math.max(0,Math.min((+hit.getAttribute('y')+rowH)*scale+4,box.clientHeight-tip.offsetHeight)),x=sx(r.max)*scale+12;
    tip.style.transform='translate('+Math.round(Math.min(x,box.clientWidth-tip.offsetWidth-4))+'px,'+Math.round(y)+'px)';
   };
   hit.addEventListener('pointerenter',show);hit.addEventListener('focus',show);
   hit.addEventListener('pointerleave',()=>tip.hidden=true);hit.addEventListener('blur',()=>tip.hidden=true);
  }
 }
 new ResizeObserver(draw).observe(box);
 redraw.push(draw);
 const body=byId('factorTable').querySelector('tbody');
 for(const r of rows){
  const row=document.createElement('tr');
  for(const c of [r.label,num(r.min,4),num(r.mean,4),num(r.max,4),int(r.above_half)+' / '+int(r.n)]){const td=document.createElement('td');td.textContent=c;row.append(td)}
  body.append(row);
 }
}


// Independent forward pass through the original mask generator on the benchmark.
if(typeof NATURAL_MASKS!=='undefined'&&NATURAL_MASKS.summary?.length){
 const {summary,meta}=NATURAL_MASKS;
 const count=summary.reduce((n,r)=>n+r.n,0);
 const full=count===PAIRS&&meta.pairs===PAIRS&&Object.entries(TOTAL).every(([task,n])=>summary.some(r=>r.task===task&&r.n===n));
 const table=byId('naturalTable');
 const columns=r=>[r.opened_any,r.n-r.opened_any,r.n,...r.opened];
 const cells=values=>[...values.slice(0,3).map(int),values.slice(3).map(int).join(' / ')];
 const totals=summary.map(columns).reduce((a,b)=>a.map((v,i)=>v+b[i]));
 for(const r of summary)row(table.tBodies[0],[SETS[r.task],...cells(columns(r))]);
 byId('naturalCounts').hidden=false;
 redraw.push(()=>{
  table.tFoot.replaceChildren();
  row(table.tFoot,[t('Total','合计'),...cells(totals)]);
  const scope=full?t('All '+int(count)+' pairs','全部 '+int(count)+' 对图像'):t('Subset · '+int(count)+' pairs','子集 · '+int(count)+' 对图像');
  byId('naturalNote').textContent=scope+t('. These counts come from the official mask path alone. They measure opening, without modifying masks or scoring outputs.',
   '。仅前向执行官方掩码生成路径，逐层统计非空掩码。不修改掩码，也不评估输出图像。');
 });
}

// An intervention can be compared only with the released run on the same image.
if(typeof INTERVENTIONS!=='undefined'){
 const {summary,meta,groups=[]}=INTERVENTIONS;
 const variants=['released','closed','open-1','open-5','bypass'];
 const ref=summary.filter(s=>s.variant==='released');
 const samples=ref.reduce((sum,s)=>sum+s.n,0),runs=summary.reduce((sum,s)=>sum+s.n,0);
 const full=meta.complete===true&&samples===PAIRS&&runs===PAIRS*variants.length&&
  Object.entries(TOTAL).every(([task,n])=>variants.every(variant=>summary.some(r=>r.task===task&&r.variant===variant&&r.n===n)));
 const sum=(rows,key)=>rows.reduce((v,r)=>v+r[key],0);
 const test=summary.filter(s=>s.variant==='closed');
 const changed=sum(test,'n')-sum(test,'unchanged');
 const closedOnly=ref.every(r=>r.opened.every(n=>n===0));
 let filter='all';
 // Compare PSNR outcomes only when every image has a measured result in this run.
 const treatments=variants.slice(1);
 const counted=full&&[...summary,...groups].every(s=>
  Number.isInteger(s.psnr_up)&&s.psnr_up>=0&&Number.isInteger(s.psnr_down)&&s.psnr_down>=0&&
  s.psnr_up+s.psnr_down<=s.n&&s.n>0&&Number.isFinite(s.delta_db));
 let treatment='closed';
 const impact=document.createElement('div');
 if(counted){
  impact.id='maskImpact';
  impact.innerHTML='<div class="row"><h4></h4><div class="buttons" id="impactVariant"></div></div>'+
   '<div id="impactKey"></div><div id="impactRows" aria-live="polite"></div>';
  byId('groupButtons').after(impact);
 }
 function renderImpact(){
  if(!counted)return;
  const data=filter==='all'?summary:groups.filter(s=>s.natural===filter);
  const labels=[t('Higher','上升'),t('Equal','持平'),t('Lower','下降')];
  const legend=byId('impactKey');
  const item=(label,css)=>{
   const span=document.createElement('span');
   span.textContent=label;span.className=css;return span;
  };
  legend.replaceChildren(...labels.map((label,i)=>item(label,'outcome'+i)),
   item(t('Mean Δ vs. released','均值 Δ 相对原模型'),'meanKey'));
  const rows=byId('impactRows');rows.replaceChildren();
  for(const s of data.filter(r=>r.variant===treatment)){
   const counts=[s.psnr_up,s.n-s.psnr_up-s.psnr_down,s.psnr_down];
   const line=document.createElement('div');line.className='impactRow';
   const bar=document.createElement('span');bar.className='impactBar';bar.setAttribute('aria-hidden','true');
   const values=document.createElement('span');values.className='impactValues';
   counts.forEach((count,i)=>{
    const part=item('','outcome'+i);part.style.flexGrow=count;bar.append(part);
    const value=item(['↑ ','= ','↓ '][i]+int(count),'outcome'+i);
    value.title=labels[i]+' · '+num(100*count/s.n,1)+'%';
    values.append(value);
   });
   line.append(item(SETS[s.task]+' · '+int(s.n),'impactName'),bar,values,item(signed(s.delta_db,4)+' dB','impactDelta'));
   rows.append(line);
  }
 }
 function renderTable(){
  renderImpact();
  const data=filter==='all'?summary:groups.filter(s=>s.natural===filter);
  const body=byId('forceTable').tBodies[0];body.replaceChildren();
  for(const s of data){
   const base=data.find(r=>r.task===s.task&&r.variant==='released');
   const opened=s.variant==='bypass'?'—':s.opened.map(int).join(' / ');
   row(body,[SETS[s.task],s.variant,int(s.n),opened,int(s.n-s.unchanged),num(s.psnr_db,3),
    signed(s.delta_db,4),num(s.ssim,5),signed(s.delta_ssim??(s.ssim-base.ssim),6),
    s.psnr_up==null?'—':int(s.psnr_up)+' / '+int(s.psnr_down)]);
  }
  const refs=data.filter(s=>s.variant==='released');
  byId('groupNote').textContent=t('Reference images · ','原模型图像数 · ')+int(sum(refs,'n'))+' · '+
   refs.map(s=>SETS[s.task]+' '+int(s.n)).join(' / ')+
   (data.some(s=>s.psnr_up==null)?t('. The pilot summary omits counts of PSNR increases and decreases.','。初步实验汇总未列出指标升降次数。'):'');
 }
 redraw.push(()=>{
  byId('forceHeadline').textContent=full?t('Forced closure','强制关闭掩码'):t('Pilot · '+int(samples)+' images','初步实验 · '+int(samples)+' 张图像');
  const main=t('Closing the mask changed '+int(changed)+' of '+int(samples)+' outputs.',
   '强制关闭使 '+int(samples)+' 张图像中的 '+int(changed)+' 张输出发生变化。');
  const focused=groups.filter(r=>r.variant==='closed'&&r.natural==='open'&&['dehaze','deblur'].includes(r.task));
  const deltas=focused.map(r=>SETS[r.task]+' '+signed(r.delta_db)+' dB').join(' · ');
  byId('forceResult').textContent=closedOnly?
   t('On '+ref.map(s=>SETS[s.task]).join(' and ')+', every mask was already empty. '+main+' This check cannot tell us what happens when a mask opens.',
    ref.map(s=>SETS[s.task]).join(' 和 ')+' 的原掩码均为空。'+main+'这组实验无法说明自然开启时的效果。'):
   main+(focused.length?t(' Mean PSNR change on naturally open images · ','自然开启组的平均 PSNR 变化 · ')+deltas:'');
  const device={cuda:'CUDA',mps:'Apple MPS',cpu:'CPU'}[meta.device]||meta.device;
  byId('forceNote').textContent=(full?t('Full evaluation','全量实验'):t('Pilot subset','初步实验子集'))+
    ' · '+int(samples)+' / '+int(PAIRS)+t(' images',' 张图像')+' · '+int(runs)+' / '+int(PAIRS*variants.length)+t(' runs',' 次运行')+
    ' · '+device+' FP32 · '+meta.weights;
  if(counted){
   impact.querySelector('h4').textContent=t('PSNR change by image','逐图 PSNR 变化');
   buttons(byId('impactVariant'),treatments.map(v=>[v,v]),treatment,v=>{treatment=v;renderImpact()});
  }
  const choices=[['all',t('All images','全部图像')],['open',t('Naturally open','自然开启')],['closed',t('Naturally closed','自然关闭')]];
  if(groups.length)buttons(byId('groupButtons'),choices.filter(([g])=>g==='all'||groups.some(s=>s.natural===g)),filter,g=>{filter=g;renderTable()});
  renderTable();
 });
}

translate();
new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
// Support shared links to a particular analysis while keeping the first view compact.
function reveal(){
 const section=byId(location.hash.slice(1));
 if(!section?.matches('details.studyFold')||section.open)return;
 section.open=true;
 section.scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',reveal);
reveal();
})();
