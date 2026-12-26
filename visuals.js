(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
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
})();
