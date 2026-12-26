(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let step=0, timer;
 const sequence=[
 ['Project','At each decoder scale, AdaIR resizes the degraded image and projects its RGB channels into a feature map.'],
 ['Split','A learned mask selects a central rectangle of the shifted Fourier spectrum. Inverse transforms return two spatial feature maps.'],
 ['Modulate','The low band guides channel weighting in the high band. The high band highlights spatial locations in the low band.'],
 ['Reconstruct','The decoder combines the modulated features with its own representation. The network adds the predicted correction to the input.']
 ];
 function select(i){
  step=i;
  buttons('methodSteps',sequence.map(([name],j)=>[j,'0'+(j+1)+'  '+name]),i,select);
  $('stepText').textContent=sequence[i][1];drawNet();
 }
 $('playSteps').onclick=()=>{
  if(timer){clearInterval(timer);timer=null}
  else{select((step+1)%4);timer=setInterval(()=>select((step+1)%4),5000)}
  $('playSteps').textContent=timer?'Ⅱ Pause':'▶ Play steps';
 };
 function canvas(id,paintFrame){
  const el=$(id),ctx=el.getContext('2d');
  let visible=false,last=0,handle;
  function render(){
   const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio);
   if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
    el.width=Math.round(w*d);el.height=Math.round(h*d);
   }
   ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
   paintFrame(ctx,w,h,reduced.matches?0:performance.now()/1000);
  }
  function tick(t){
   if(!visible||reduced.matches)return;
   if(t-last>45){last=t;render()}
   handle=requestAnimationFrame(tick);
  }
  function start(){cancelAnimationFrame(handle);render();tick(0)}
  new ResizeObserver(render).observe(el);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;start()}).observe(el);
  reduced.addEventListener('change',start);return render;
 }
 canvas('waves',(c,w,h,t)=>{
  for(const side of [0,1]){
   c.save();if(side){c.translate(w,0);c.scale(-1,1)}
   const span=w*(w<760?.35:.41),g=c.createLinearGradient(0,0,span,0);
   g.addColorStop(0,side?'#7791ff':'#31ebcc');g.addColorStop(.53,side?'#46ccff88':'#39bfff88');g.addColorStop(1,'#6e9aff00');
   c.strokeStyle=g;
   for(let i=0;i<54;i++){
    let k=i/53;c.beginPath();c.lineWidth=i%9===0?1.35:.7;
    c.globalAlpha=(w<760?.25:.78)*(.4+.6*k);
    for(let x=0;x<=span;x+=3){
     let u=x/span,a=7*u+2*k+.32*Math.sin(t*.4+k)+side*.8;
     let y=.36+.22*Math.cos(a)+.11*Math.sin(11*u-3*k+t*.28+side)+.17*k;
     c.lineTo(x,h*y);
    }
    c.stroke();
   }
   c.restore();
  }
 });
 const drawNet=canvas('network',(c,w,h,t)=>{
  const small=w<640;
  const x=small?[.5,.5,.23,.77,.5,.5]:[.087,.29,.5,.5,.71,.913];
  const y=small?[.09,.29,.5,.5,.71,.91]:[.5,.5,.25,.75,.5,.5];
  const bw=small?Math.min(138,w*.44):Math.min(154,w*.17),bh=small?40:56;
  const pts=x.map((v,i)=>[v*w,y[i]*h]);
  for(const [a,b,j] of [[0,1,0],[1,2,1],[1,3,1],[2,4,2],[3,4,2],[4,5,3]]){
   const [sx,sy]=pts[a],[ex,ey]=pts[b];
   c.lineWidth=2;c.strokeStyle=j===step?'#009889':'#b9cdd3';c.beginPath();c.moveTo(sx,sy);c.lineTo(ex,ey);c.stroke();
   if(j===step){
    let f=reduced.matches?.5:t%1;c.beginPath();c.fillStyle='#00ba9f';c.arc(sx+(ex-sx)*f,sy+(ey-sy)*f,4,0,7);c.fill();
   }
  }
  pts.forEach(([px,py],i)=>{
   const on=[0,0,1,1,2,3][i]===step;
   c.beginPath();c.roundRect(px-bw/2,py-bh/2,bw,bh,9);
   c.fillStyle=on?'#10334a':i===2?'#d6f6ee':i===3?'#e2e8ff':'#fff';c.fill();
   c.strokeStyle=on?'#10334a':'#c5d8df';c.lineWidth=1;c.stroke();
   c.fillStyle=on?'#91ffde':'#18354d';c.textAlign='center';c.textBaseline='middle';c.font='600 '+Math.min(16,bw/8.4)+'px Segoe UI, sans-serif';
   c.fillText(['RGB input','Projection','Low band','High band','Modulation','Decoder'][i],px,py);
  });
 });
 select(0);
})();
