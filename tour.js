(()=>{
 const film=$('reel'), parts=[[0,'Five tasks'],[4,'Restoration results'],[29,'Same scene'],[36,'Mask threshold'],[43,'Frequency gates'],[49,'Low-light stress test'],[55,'Reproduction']];
 for(const [time,name] of parts){
  const btn=document.createElement('button');
  btn.innerHTML='<span>0:'+String(time).padStart(2,'0')+'</span>'+name;
  btn.onclick=()=>{
   film.currentTime=time;
   if(film.getBoundingClientRect().top<60)film.scrollIntoView({block:'center'});
   film.play().catch(()=>{film.focus()});
  };
  $('chapters').append(btn);
 }
 function mark(){
  const index=parts.filter(([time])=>time<=film.currentTime+.01).length-1;
  [...$('chapters').children].forEach((el,i)=>el.setAttribute('aria-current',i===index?'true':'false'));
 }
 mark();film.ontimeupdate=mark;
 const series=['0073_0.8_0.16','669'].map(id=>SWEEP.filter(d=>d.scene===id).sort((a,b)=>a.size-b.size));
 const colors=['#006f67','#9a511f'];
 function render(){
  const idx=+$('sweepIndex').value;
  const w=Math.max(300,$('sweepPlot').clientWidth),h=w<500?185:218;
  const x=i=>47+i*(w-67)/8,y=p=>h-33-p*(h-49);
  let svg='<svg role="img" aria-label="Low-frequency energy by input width" viewBox="0 0 '+w+' '+h+'">';
  for(const v of [0,.25,.5,.75,1])svg+='<path d="M47 '+y(v)+'H'+(w-20)+'" stroke="#ccdade"/><text x="38" y="'+(y(v)+4)+'" text-anchor="end">'+v*100+'%</text>';
  svg+='<path d="M'+x(idx)+' 9V'+(h-26)+'" stroke="#26465b" stroke-dasharray="4 4"/>';
  for(const [j,a] of series.entries()){
   svg+='<polyline points="'+a.map((d,i)=>x(i)+','+y(d.energy)).join(' ')+'" fill="none" stroke="'+colors[j]+'" stroke-width="2.5"/>';
   a.forEach((d,i)=>{
    svg+='<circle cx="'+x(i)+'" cy="'+y(d.energy)+'" r="'+((i===idx?7:4)-2*j)+'" fill="'+colors[j]+'"/>';
    if(!j)svg+='<text x="'+x(i)+'" y="'+(h-8)+'" text-anchor="middle">'+d.size+'</text>';
   });
  }
  $('sweepPlot').innerHTML=svg+'</svg>';
  $('sweepLabel').textContent=series[0][idx].size+' px';
  $('sweepValues').innerHTML=series.map((a,j)=>'<div style="color:'+colors[j]+'">'+['Glass towers','Bowling alley'][j]+'<strong>'+fixed(a[idx].energy*100)+'%</strong>'+a[idx].bins+' bins · radii '+a[idx].rh+' × '+a[idx].rw+'</div>').join('');
 }
 $('sweepIndex').oninput=render;
 $('sweepPlot').onclick=e=>{
  const r=$('sweepPlot').getBoundingClientRect();
  $('sweepIndex').value=Math.round(8*(e.clientX-r.left-47)/(r.width-67));render();
 };
 new ResizeObserver(render).observe($('sweepPlot'));render();
})();
