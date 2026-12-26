from pathlib import Path
import csv,json,statistics
out=Path(__file__).resolve().parents[1]/'results/phase3'
ds=[json.loads(p.read_text()) for p in sorted((out/'records').glob('*.json'))]
assert len(ds)==1014
stats=list(csv.DictReader((out/'summary.csv').open(encoding='utf-8-sig')))
names=dict(denoise_25='BSD68',enhance='LOL-v1',derain='Rain100L',dehaze='SOTS-Outdoor',deblur='GoPro',scale='分辨率探针')
lines=['# AdaIR-5D 频率掩码与混合退化实验','',
'[交互实验](lab/index.html) · [可编辑结构图](lab/architecture.drawio) · [方法与复现步骤](../../experiments/PHASE3.md) · [原始掩码与特征](raw/)',
'','## 掩码是否随输入变化？','',
'在 1,014 次带频域记录的推理中，分别读取三个 AFLB 的局部 mask、threshold 和复数频谱。以下是低频掩码至少命中一个频点的次数。n 包括同一场景的多种条件，不能解释成独立图片数。','',
'| 数据 | n | AFLB 1 | AFLB 2 | AFLB 3 |','|---|---:|---:|---:|---:|']
for task,name in names.items():
    group=[d for d in ds if d['task']==task]
    counts=[sum(d['layers'][i]['bins']>0 for d in group) for i in range(3)]
    lines.append(f'| {name} | {len(group)} | '+' | '.join(map(str,counts))+' |')
lines+=['','用同一中心视野缩放后，第三阶段的掩码从空变成 2×2。下表的频点数与能量来自真实投影特征，能量按所有通道的平方幅值求和。','',
'| 场景 | 输入边长 | 特征边长 | α | β | 低频点数 | 低频能量 |','|---|---:|---:|---:|---:|---:|---:|']
for d in ds:
    if d['task']=='scale':
        v=d['layers'][2]
        lines.append(f"| {d['id']} | {d['size']} | {v['w']} | {v['alpha']:.5f} | {v['beta']:.5f} | {v['bins']} | {v['energy']:.2%} |")
err=max(v['error'] for d in ds for v in d['layers'])
lines+=['',f'全部阶段在取模前重新合成复频谱并做逆变换，实部对投影特征的最大绝对误差为 {err:.3g}。掩码全零时低频引导图为黑色，但值向量仍来自解码端。四张图共 12 个交叉注意力记录显示查询全零、注意力均匀、输出 RMS 非零。见 [attention.csv](attention.csv)。',
'','## 噪声强度与混合退化','',
'每一行以同一批图的清晰参考为标准，算术平均 RGB 指标。Δ 为加噪后模型输出 PSNR 减去该组无额外噪声的模型输出 PSNR。最后一列比较单图输出和输入。','',
'| 数据 | σ | n | 输入 dB | 输出 dB | 输入 SSIM | 输出 SSIM | Δ dB | PSNR 改善张数 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|']
for r in stats:
    if r['task']=='deblur':continue
    initial=f"{float(r['input_db']):.2f}" if r['input_db'] else '∞'
    lines.append(f"| {names[r['task']]} | {r['sigma']} | {r['n']} | {initial} | {float(r['db']):.2f} | {float(r['input_ssim']):.4f} | {float(r['ssim']):.4f} | {float(r['delta_vs_sigma0']):+.2f} | {r['improve_input']} |")
lines+=['','![噪声扫描](figures/noise.svg)','',
'在干净输入上仍产生了变化，平均 PSNR 36.99 dB。σ=75 时平均 SSIM 约 0.50，去噪仍提高 PSNR，但细节损失明显。Rain100L 叠加噪声后，即使恢复结果优于复合输入，仍远低于只去雨的输出。低光组合出现增亮不足。不能仅凭这些相关性把失败归因于频率掩码。','']
for k in ['denoise_25','derain','enhance','dehaze']:
    lines.append(f"![{names[k]}](figures/{k}.png)\n")
lines+=['以上为固定噪声种子的单次评测，非多次训练或跨随机种子的统计检验。BSD68、Rain100L、LOL-v1 跑完整测试集，SOTS-Outdoor 沿用第二阶段等距抽样 100 张；两个 GoPro 样本只用于提取频域信息。论文表 11 的三任务配置与此处五任务权重不同。']
(out/'report.md').write_text('\n'.join(lines),encoding='utf8')
