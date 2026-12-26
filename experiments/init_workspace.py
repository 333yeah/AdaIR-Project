"""Seed the local experiment directories without replacing existing results."""
from pathlib import Path
from shutil import copyfile
root=Path(__file__).resolve().parents[1]
inputs=root/'experiments/inputs'
for folder in ['datasets/raw','checkpoints','third_party','results/phase2','results/phase3/lab','results/phase9']:
    (root/folder).mkdir(parents=True,exist_ok=True)
for f in ['shared_reference.csv','selection.json']:
    dest=root/'results/phase2'/f
    if not dest.exists():copyfile(inputs/f,dest)
for f in ['fft.js','style.css','architecture.svg','architecture.drawio','index.html','lab.js']:
    source={'index.html':inputs/'lab-template.html','lab.js':inputs/'lab-template.js'}.get(f,root/f)
    dest=root/'results/phase3/lab'/f
    if not dest.exists():copyfile(source,dest)
print('Workspace initialized in',root)
