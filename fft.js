// Radix-2 separable DFT on a real 256 x 256 grayscale patch.
const N=256, NN=N*N;
function fftLine(re,im,start,step,inv){
  let j=0;
  for(let i=1;i<N;i++){
    let b=N>>1;
    while(j&b){j^=b;b>>=1} j^=b;
    if(i<j){
      const a=start+i*step,c=start+j*step;
      [re[a],re[c]]=[re[c],re[a]];[im[a],im[c]]=[im[c],im[a]];
    }
  }
  for(let len=2;len<=N;len*=2){
    const theta=(inv?2:-2)*Math.PI/len,cr=Math.cos(theta),ci=Math.sin(theta);
    for(let offset=0;offset<N;offset+=len){
      let wr=1,wi=0;
      for(let k=0;k<len/2;k++){
        const a=start+(offset+k)*step,b=a+len/2*step;
        const r=re[b]*wr-im[b]*wi,i=re[b]*wi+im[b]*wr;
        re[b]=re[a]-r;im[b]=im[a]-i;re[a]+=r;im[a]+=i;
        const next=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=next;
      }
    }
  }
}
function fft2(re,im,inv=false){
  for(let i=0;i<N;i++)fftLine(re,im,i*N,1,inv);
  for(let i=0;i<N;i++)fftLine(re,im,i,N,inv);
  if(inv)for(let i=0;i<NN;i++){re[i]/=NN;im[i]/=NN}
}
function transform(gray){
  const re=Float64Array.from(gray),im=new Float64Array(NN);
  fft2(re,im);
  return {re,im};
}
function decompose(freq,rx,ry){
  const rr=freq.re.slice(),ii=freq.im.slice(),hr=rr.slice(),hi=ii.slice();
  const mag=new Float64Array(NN),mask=new Uint8Array(NN);
  let total=0,power=0;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=y*N+x,k=((y+128)%N)*N+(x+128)%N;
    const p=rr[i]**2+ii[i]**2;total+=p;
    mag[k]=Math.log1p(Math.sqrt(p)/N);
    if(Math.min(x,N-x)<=rx && Math.min(y,N-y)<=ry){
      mask[k]=1;hr[i]=hi[i]=0;power+=p;
    }else rr[i]=ii[i]=0;
  }
  fft2(rr,ii,true);fft2(hr,hi,true);
  return {low:rr,high:hr,mask,mag,share:power/total};
}
