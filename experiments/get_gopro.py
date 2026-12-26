"""Download only GoPro test members using HTTP Range and the ZIP central directory."""
import concurrent.futures, zipfile, subprocess
from pathlib import Path
raw=Path("datasets/raw")
url="https://huggingface.co/datasets/Michael-Li-Hugging/GoPro_data/resolve/main/GoPro.zip"
size=6502917124
base=size-3000000
start=4122982736
block=48000000
def fetch(offset):
    end=min(offset+block,base) if offset!=base else size
    p=raw/('tail.bin' if offset==base else f'part{offset}.bin')
    for _ in range(10):
        n=p.stat().st_size if p.exists() else 0
        if n==end-offset: return
        assert n<end-offset
        with p.open('ab') as dst:
            subprocess.run(['curl.exe','-fsSL','--max-time','160','-r',f'{offset+n}-{end-1}',url],stdout=dst)
    raise ValueError(p)
fetch(base)
with concurrent.futures.ThreadPoolExecutor(3) as pool:
    for i,_ in enumerate(pool.map(fetch,range(start,base,block))): print(i+1,flush=True)
class Parts:
    pos=0
    def seek(self,n,whence=0):
        self.pos=[0,self.pos,size][whence]+n
        return self.pos
    def tell(self): return self.pos
    def seekable(self): return True
    def read(self,n=-1):
        end=size if n<0 else min(self.pos+n,size)
        result=bytearray()
        while self.pos<end:
            offset=start+(self.pos-start)//block*block
            if self.pos>=base: offset=base
            with (raw/('tail.bin' if offset==base else f'part{offset}.bin')).open('rb') as f:
                f.seek(self.pos-offset)
                b=f.read(end-self.pos)
            assert b
            result.extend(b)
            self.pos+=len(b)
        return bytes(result)
with zipfile.ZipFile(Parts()) as z:
    for kind in ('input','target'):
        out=Path('datasets/test/deblur')/kind
        out.mkdir(exist_ok=True,parents=True)
        for name in z.namelist():
            if name.startswith('GoPro/test/GoPro/'+kind+'/') and name.endswith('.png'):
                (out/Path(name).name).write_bytes(z.read(name))
        assert len(list(out.glob('*.png')))==1111
