const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert');
(async()=>{
const root=path.resolve(__dirname,'../results/phase3');
const browser=await chromium.launch({executablePath:'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',headless:true,args:['--disable-gpu']});
try{
const page=await browser.newPage({viewport:{width:1400,height:960}});
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('requestfailed',r=>errors.push(r.url()));
await page.goto(pathToFileURL(path.join(root,'lab/index.html')).href);
console.log(errors);
const info=await page.evaluate(()=>({stat:document.querySelector('#stats').textContent,error:document.querySelector('#err').textContent}));
console.log(info);
await page.screenshot({path:path.join(root,'preview.png')});
for(const id of ['traces','fft','tests']){
  await page.locator('#'+id).screenshot({path:path.join(root,'figures',id+'.png')});
}
await page.click('#pair');
assert.equal(await page.inputValue('#scene'),'227092');
await page.click('#pair');
assert.equal(await page.inputValue('#scene'),'rain-050');
for(const b of await page.locator('#examples button').all()){
  await b.click();
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('#stress img')].map(im=>im.decode())));
}
console.log(await page.evaluate(async()=>{
  let count=0;
  for(const d of cases){
    showTask(d.task,d.id,levels(d));
    if(current.scene!==d.scene)throw Error(d.scene);
    for(let i=1;i<=3;i++){
      layer=i;trace();
      await Promise.all(['input','output','low','high','spectrum'].map(k=>$(k).decode()));
      if($('low').naturalWidth!==d.layers[i-1].w)throw Error('size');
      count++;
    }
  }
  let err=0;
  for(const radius of [[0,0],[128,128],[12,27],[0,7]]){
    const d=decompose(freq,...radius);
    for(let i=0;i<NN;i++)err=Math.max(err,Math.abs(d.low[i]+d.high[i]-gray[i]));
    if(radius[0]===128&&Math.abs(1-d.share)>1e-8)throw Error('passband');
  }
  if(err>1e-8)throw Error('fft');
  if(count!==150)throw Error('missing trace');
  return {count,err};
}));
await page.selectOption('#task','denoise_25');
await page.click('#ref');
await page.locator('#rx').press('End');
await page.locator('#metric button').last().click();
await page.setViewportSize({width:390,height:844});
await page.evaluate(()=>window.scrollTo(0,0));
await page.screenshot({path:path.join(root,'mobile.png')});
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepStrictEqual(errors,[]);
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
