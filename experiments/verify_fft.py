"""Compare the browser DFT with NumPy, including individual bands and axis order."""
from pathlib import Path
import numpy as np
import subprocess,json,base64
lab=Path(__file__).resolve().parents[1]/'results/phase3/lab'
script=(lab/'fft.js').read_text()+"""
const gray=Uint8Array.from(Buffer.from(JSON.parse(require('fs').readFileSync(0,'utf8')),'base64'));
const f=transform(gray);
for(const [x,y] of [[0,0],[128,128],[7,19],[32,1]]){
  const {low,high}=decompose(f,x,y);
  process.stdout.write(Buffer.from(low.buffer)); process.stdout.write(Buffer.from(high.buffer));
}"""
cases=json.loads((lab/'data.js').read_text().split('=',1)[1][:-1])['cases']
for case in [cases[0],cases[-1]]:
    gray=case['gray']
    f=np.fft.fft2(np.frombuffer(base64.b64decode(gray),dtype='u1').reshape(256,256).astype(float))
    result=subprocess.run(['node','-e',script],input=json.dumps(gray).encode(),capture_output=True,check=True)
    output=np.frombuffer(result.stdout,dtype='<f8').reshape(4,2,256,256)
    freq=np.abs(np.fft.fftfreq(256)*256)
    for (x,y),js in zip([(0,0),(128,128),(7,19),(32,1)],output):
        mask=(freq[:,None]<=y)&(freq[None,:]<=x)
        true=np.array([np.fft.ifft2(f*k).real for k in [mask,~mask]])
        err=np.max(np.abs(js-true))
        assert err<1e-8
        print(case['scene'],x,y,err)
