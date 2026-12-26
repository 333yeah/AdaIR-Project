(()=>{
 // Published AdaIR-5D scores, Cui et al., Table 5 (paper p. 12).
 const publication=[
 ['enhance',23.00,.845,15],['denoise_25',31.35,.889,68],['derain',38.02,.981,100],
 ['dehaze',30.53,.978,500],['deblur',28.12,.858,1111]
 ];
 function comparison(key){
  const ps=key==='psnr',places=ps?2:3,unit=ps?'dB':'SSIM',max=ps?40:1;
  buttons('compareMode',[['psnr','PSNR (dB)'],['ssim','SSIM']],key,comparison);
  const view=$('replica');
  view.innerHTML='<div class="pairHead"><span>Test set</span><span>Coverage</span><span class="paired">0 – '+max+' '+unit+'</span><span>Paper</span><span>Ours</span><span>Δ</span></div>';
  for(const [task,db,sim,total] of publication){
   const rec=EVALS.find(row=>row.task===task);
   const p=ps?db:sim,ours=Number(Number(rec[ps?'restored_psnr_db':'restored_ssim']).toFixed(places));
   const delta=Number((ours-p).toFixed(places)),full=Number(rec.n)===total;
   const row=document.createElement('div');
   row.className='pairRow'+(full?'':' subset');
   row.innerHTML='<strong>'+sets[task]+'</strong><span class="coverage">'+(full?'Full':'Sample')+' · '+rec.n+'/'+total+'</span>'+
    '<div class="paired" aria-hidden="true"><div style="width:'+p/max*100+'%"></div><div style="width:'+ours/max*100+'%"></div></div>'+
    '<span>'+p.toFixed(places)+'</span><strong>'+ours.toFixed(places)+'</strong><span>'+(delta>0?'+':'')+delta.toFixed(places)+'</span>';
   view.append(row);
  }
  $('compareNote').innerHTML='Δ = ours − paper, calculated from the displayed values.<span class="barLegend"> Bars show the paper above our reproduction.</span>'+(ps?'':' SSIM is shown to three decimals to match Table 5.');
 }
 comparison('psnr');
 const city='0073_0.8_0.16';
 for(const d of cases.filter(d=>d.task==='scale'&&d.id===city).sort((a,b)=>a.size-b.size)){
  const m=d.layers[2],btn=document.createElement('button');
  btn.dataset.scene=d.scene;
  btn.innerHTML='<span>'+d.size+' px ↘</span><div class="matrix"><img loading="lazy" src="trace/'+d.scene+'/3/spectrum.png" alt="Block 3 spectrum"><canvas width="160" height="160" aria-label="Central mask"></canvas></div><strong>'+m.bins+' bins</strong> <span>'+fixed(m.energy*100)+'% energy</span>';
  const ctx=btn.querySelector('canvas').getContext('2d');
  m.center.forEach((v,i)=>{ctx.fillStyle=v?'#fff':'#183448';ctx.fillRect(i%16*10,Math.floor(i/16)*10,9,9)});
  btn.onclick=()=>{layer=3;showTask('scale',city,d.size);$('explorer').scrollIntoView()};
  $('scaleStrip').append(btn);
 }
 function update(){
  if(!current)return;
  for(const b of $('scaleStrip').children)b.setAttribute('aria-pressed',String(current.scene===b.dataset.scene));
  $('sourceNote').textContent=current.task==='scale'?'Resolution probe · Resized center crop. Choose a side length to see its effect on block 3.':'Full evaluation frame · Cropped to multiples of 16. Its mask can differ from the resized examples above.';
 }
 new MutationObserver(update).observe($('score'),{childList:true});update();
 $('storyDark').addEventListener('click',()=>example('enhance'));
 // A single, reversible hint. Stop immediately on interaction.
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!location.hash){
  const hint=async()=>{
   try{await Promise.all([$('cleaned').decode(),$('degraded').decode()])}catch{return}
   if(window.scrollY>50||sweep||wipe.value!=='475'||active!=='dehaze'||slot!==0||refMode)return;
   let id;
   function cancel(){cancelAnimationFrame(id);for(const ev of events)window.removeEventListener(ev,cancel,true)}
   const events=['pointerdown','keydown','scroll','touchstart'];
   events.forEach(ev=>window.addEventListener(ev,cancel,true));
   const start=performance.now();
   function frame(t){
    const progress=Math.max(0,Math.min(1,(t-start)/2200));
    wipe.value=475-255*Math.sin(Math.PI*progress)**2;move();
    if(progress<1)id=requestAnimationFrame(frame);else cancel();
   }
   id=requestAnimationFrame(frame);
  };
  hint();
 }
})();
