from pathlib import Path
from zipfile import ZipFile
from shutil import copyfile
raw=Path('datasets/raw')
root=Path('datasets/test')
for task in ('denoise','derain','enhance','dehaze'):
    for side in ('input','target'):
        (root/task/side).mkdir(exist_ok=True,parents=True)
for p in (raw/'bsd/CBSD68/original').glob('*.jpg'):
    copyfile(p,root/'denoise/target'/p.name)
for file,task,src,dst in [('lol','enhance','test/low/','test/high/'),('rain','derain','Rain100L/rainy/','Rain100L/'),('sots','dehaze','SOTS/outdoor/hazy/','SOTS/outdoor/gt/')]:
    with ZipFile(raw/(file+'.zip')) as z:
        for path in sorted(z.namelist()):
            if not path.startswith(src) or path.endswith('/'): continue
            name=Path(path).name
            gt={'rain':'no'+name,'lol':name,'sots':name.split('_')[0]+'.png'}[file]
            (root/task/'input'/name).write_bytes(z.read(path))
            (root/task/'target'/(Path(name).stem+'.png')).write_bytes(z.read(dst+gt))
for t,n in [('denoise',68),('derain',100),('enhance',15),('dehaze',500)]:
    print(t,len(list((root/t/'target').iterdir())))
    assert len(list((root/t/'target').iterdir()))==n
