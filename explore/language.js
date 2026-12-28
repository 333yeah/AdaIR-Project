(() => {
  const link = document.getElementById('language');
  const originals = new WeakMap();
  function restore(node) {
    if (originals.has(node)) node.data = originals.get(node);
    else node.childNodes.forEach(restore);
  }
  const labels = {
    'The two weighted branches are added and projected. Another cross-attention step updates the decoder. Subsequent refinement and a residual correction produce the final image.':
      '两个加权支路相加后投影。再通过交叉注意力更新解码器，经过细化和残差校正得到最终图像。',
    'The high branch selects where to weight the low branch. The low branch selects which high channels to weight. The bars show all 96 measured channel weights on a 0\u20131 scale.':
      '高频支路选择低频支路中需要加权的位置，低频支路选择需要加权的高频通道。条形图展示全部 96 个实测通道权重，范围为 0–1。',
    'The low guide is zero here. Its zero query gives uniform attention, so the low branch still receives the mean of the decoder value channels within each head.':
      '此处低频引导为零，零查询产生均匀注意力。低频支路仍会接收每个头内解码器值通道的平均值。',
    'Each guide queries decoder features. The low and high branches now contain information from the decoder, including textures absent from the guides.':
      '两个引导分别查询解码器特征。高低频支路都得到了解码器信息，包括引导中缺失的纹理。',
    'Low light': '低光增强',
    Denoising: '去噪',
    Deraining: '去雨',
    Dehazing: '去雾',
    Deblurring: '去模糊',
    'Low-light enhancement': '低光增强',
    Haze: '去雾',
    'Motion blur': '运动模糊',
    Noise: '噪声',
    Rain: '雨',
    'Gaussian noise': '高斯噪声',
    'Resolution probe': '分辨率实验',
    'Rain + noise': '雨 + 噪声',
    'Haze + noise': '雾 + 噪声',
    'Low light + noise': '低光 + 噪声',
    'GPU cost': 'GPU 开销',
    Restored: '复原',
    'Compare crops −': '收起局部 −',
    'Hide crops −': '收起局部 −',
    'Compare with input': '与输入对比',
    Dataset: '数据集',
    Task: '任务',
    Coverage: '覆盖情况',
    Pairs: '图像对数',
    'Median ms': '耗时中位数 (ms)',
    'Peak MiB': '峰值显存 (MiB)',
    'Δ = ours − paper, calculated from the displayed values.': 'Δ = 实测值 − 论文值，按表中显示的数值计算。',
    'Bars show the paper above our reproduction.': '上方条形表示论文结果，下方表示复现结果。',
    'SSIM is shown to three decimals to match Table 5.': 'SSIM 与表 5 一致，保留三位小数。',
    Ours: '实测',
    Gain: '增益',
    Output: '输出',
    'Glass towers': '玻璃楼',
    'Flower garden': '花园',
    Lakeshore: '湖畔',
    'City traffic': '城市交通',
    'Tree-lined path': '林荫小径',
    'Bowling alley': '保龄球道',
    Bedroom: '卧室',
    'Kitchen shelves': '厨房置物架',
    'Swimming pool': '泳池',
    'Control room': '控制室',
    'Twilight lake': '暮色湖面',
    'Ceramic vase': '陶瓷花瓶',
    Clownfish: '小丑鱼',
    Airplane: '飞机',
    'Desert crossing': '穿越沙漠',
    Savanna: '草原',
    'Base camp': '大本营',
    'Race track': '赛道',
    'Park path': '公园小径',
    'Town square': '广场',
    Courtyard: '庭院',
    Storefront: '店面',
    'Stone fence': '石栏',
    'Copied ✓': '已复制 ✓',
    'Fill frame': '填满画面',
    'Ⅱ Pause': 'Ⅱ 暂停',
    'Start again ↺': '重新开始 ↺',
    '1 Project': '1 投影',
    '2 Split': '2 分频',
    '3 Attend': '3 注意力',
    '4 Modulate': '4 调制',
    '5 Fuse': '5 融合',
    'Shifted spectrum': '平移后频谱',
    'Low branch': '低频支路',
    'High branch': '高频支路',
    'After cross-attention': '交叉注意力后',
    'Low guide': '低频引导',
    'High guide': '高频引导',
    'Degraded RGB': '退化 RGB',
    'Spatial gate': '空间门控',
    'Weighted low': '加权低频',
    'Channel gate': '通道门控',
    'Weighted high': '加权高频',
    'Fused features': '融合特征',
    'Decoder features': '解码器特征',
    'Restored RGB': '复原 RGB',
    'Spatial weighting': '空间加权',
    'Channel weighting': '通道加权',
    'Side length (px)': '边长 (px)',
    'Native input': '原始输入',
    'Same vase · switch to rain': '相同花瓶 · 切换到雨',
    'View vase · Gaussian noise': '查看花瓶 · 高斯噪声',
    'Skip to interactive results': '跳至交互演示',
    Demo: '演示',
    Findings: '发现',
    Method: '方法',
    Results: '结果',
    'Paired scenes': '同场景对照',
    'Frequency Lab': '频域实验室',
    'Stress tests': '压力测试',
    Citation: '引用',
    '▶ Watch film': '▶ 观看短片',
    'Independent reproduction': '独立复现',
    'Adaptive All-in-One Image Restoration': '基于频率挖掘与调制的',
    'via Frequency Mining and Modulation': '自适应一体化图像复原',
    'One model restores five kinds of image degradation without a task label.':
      '同一个模型无需任务标签，即可处理五类图像退化。',
    'Paper authors & affiliations': '论文作者与机构',
    'Interactive studio': '交互体验',
    'Gain map': '增益热力图',
    'Blind test': '视觉盲测',
    'Local FFT': '本地频谱',
    Present: '课堂演示',
    Paper: '论文',
    Code: '源码',
    Weights: '权重',
    Input: '输入',
    '▶ Sweep': '▶ 扫描',
    'Full image': '整图',
    Reference: '参考图',
    Reset: '重置',
    'Compare crops ＋': '对比局部 ＋',
    'Move across the large image to inspect the same 128 × 128 region in all three originals.':
      '在大图上移动指针，对比三张原图相同位置的 128 × 128 区域。',
    'Ground truth': '真实参考图',
    'Drag the divider. Scroll or pinch to zoom, then drag to pan. Double-click to reset. Scores cover the full image.':
      '拖动分隔线，滚轮或双指缩放，拖动平移，双击重置。分数按整张图计算。',
    'Inspect this scene in the lab ↗': '在实验室查看该场景 ↗',
    'Project film   /   01:00': '项目短片 / 01:00',
    'Download MP4 ↓': '下载 MP4 ↓',
    'Five restorations in one minute': '一分钟看五种复原任务',
    'Open the video': '打开视频',
    'Silent film with English captions. Wipes compare saved predictions with degraded inputs. Some views are cropped for framing. Scores use the full evaluated frames.':
      '无声短片，配英文字幕。画面对比已保存的预测与退化输入，部分画面经过裁剪，指标基于完整评测帧。',
    'Read the film summary': '阅读短片摘要',
    'The same AdaIR-5D checkpoint removes haze, brightens a dark room, suppresses rain and noise, and reduces motion blur. On a shared vase photograph, the rain residual has directional bands while the noise residual is diffuse. In the 512 px city crop, just four frequency bins hold 88.71% of the projected energy. The high branch weights locations and the low branch weights channels. On LOL-v1, adding noise reduces mean restored PSNR from 23.00 to 7.74 dB. The main evaluation covers 1,794 pairs across five complete test sets.':
      '同一份 AdaIR-5D 权重可去雾、提亮、去雨、去噪和去运动模糊。在同一张花瓶照片上，雨的残差呈方向性条带，噪声残差较分散。512 像素城市裁剪图的四个频点包含 88.71% 的投影能量。高频支路对位置加权，低频支路对通道加权。LOL-v1 加噪后，复原平均 PSNR 从 23.00 降至 7.74 dB。主评测涵盖五个完整测试集的 1,794 对图像。',
    'Independent experiments': '独立实验',
    'What we found': '主要发现',
    'Restoration tasks': '复原任务',
    'Test pairs': '测试图像对',
    'Recorded runs': '已记录运行',
    'Decoder masks ↓': '解码器掩码 ↓',
    'Reproduction ↗': '实验复现 ↗',
    'The largest PSNR gap across all five test sets is approximately 0.02 dB':
      '五个完整测试集上最大的 PSNR 差距约为 0.02 dB',
    'Compare our measurements with Table 5.': '对比实测值和论文表 5。',
    'Model analysis ↗': '模型分析 ↗',
    'Four bins hold 88.71% of the energy': '四个频点包含 88.71% 的能量',
    'See what changes when we resize the same city view.': '观察同一城市场景在不同尺寸下的变化。',
    'Mixed degradations ↗': '混合退化 ↗',
    'Added noise costs 15.26 dB in low light': '低光环境加噪后损失 15.26 dB',
    'Inspect the bowling lanes before and after adding noise.': '查看加噪前后的保龄球道。',
    '01   /   METHOD': '01 / 方法',
    'One model for five kinds of damage.': '一个模型处理五类退化',
    'A rainy street and a dim room call for different corrections. AdaIR takes a single RGB image without a task label. It uses the image’s frequency content to guide a Transformer as it reconstructs details at three scales.':
      '雨天街道和昏暗房间需要不同的校正。AdaIR 只输入一张 RGB 图像，无需任务标签。它利用频率信息引导 Transformer 在三个尺度上重建细节。',
    'Each adaptive frequency learning block (AFLB) splits a projection of the original input into low and high bands. The two branches exchange spatial and channel information before feeding it back into the decoder.':
      '每个自适应频率学习块（AFLB）将原图投影分为高低频。两个支路交换空间和通道信息，再将信息送回解码器。',
    'RECORDED WALKTHROUGH   /   AFLB 3': '实测流程 / AFLB 3',
    'Follow the signal': '跟踪信号传播',
    '▶ Play steps': '▶ 播放步骤',
    'Inspect this recording ↓': '查看记录 ↓',
    'Next step →': '下一步 →',
    'How the walkthrough was recorded': '记录方式',
    'We replayed six inputs through AdaIR-5D and recorded block 3 with forward hooks. Every saved RGB prediction matched the original 8-bit result pixel for pixel. We checked the fusion by recomputing the projection of the two gated branches. The sequence animates saved tensors. The browser does not run the network.':
      '我们用前向钩子记录了六个输入的第 3 块。每张 RGB 预测都与原始 8 位结果逐像素一致，并通过重新计算两条门控支路的投影验证融合结果。动画基于保存的张量，浏览器不运行网络。',
    'Guides are channel means of inverse-transform magnitudes. Attention and fusion maps show mean absolute activation, scaled independently for visibility. Compare patterns rather than brightness. Spatial weights and channel bars use the same fixed 0–1 scale. The enlarged mask only shows the central 16 × 16 bins.':
      '引导图为逆变换幅值的通道均值。注意力与融合图展示平均绝对激活值，各自缩放以便观察形态。空间权重和通道条共用 0–1 标尺。放大掩码仅展示中心 16 × 16 个频点。',
    'Explore the full architecture': '查看完整网络架构',
    'Open SVG ↗': '打开 SVG ↗',
    'Editable diagram ↓': '可编辑示意图 ↓',
    '02   /   INDEPENDENT EVALUATION': '02 / 独立评测',
    'How close are we to the paper?': '与论文结果相差多少？',
    'Across all five test sets, the largest difference between our mean PSNR and the value reported in Table 5 is':
      '在五个完整测试集上，我们测得的平均 PSNR 与表 5 的最大差距',
    'approximately 0.02 dB': '约为 0.02 dB',
    'Cui et al. · Table 5 ↗': 'Cui 等 · 表 5 ↗',
    'What changed across 1,794 pairs?': '1,794 对图像有哪些变化？',
    'We ran the authors’ five-task checkpoint on one RTX 5050 Laptop GPU. Compare the degraded inputs with the restored outputs below. The five scenes in each demo are a curated subset.':
      '我们在一块 RTX 5050 笔记本 GPU 上运行作者的五任务权重。下方比较退化输入和复原结果。每个任务的五张演示图均单独挑选。',
    'Per-image data ↓': '逐图数据 ↓',
    'Select a task to open the demo. We evaluated every pair in LOL-v1, BSD68 (σ = 25), Rain100L, SOTS-Outdoor and GoPro.':
      '选择任务打开演示。我们评估了 LOL-v1、BSD68（σ = 25）、Rain100L、SOTS-Outdoor 和 GoPro 中的全部测试图像对。',
    'Evaluation protocol and limitations': '评测方法与局限',
    'We center-cropped each image to multiples of 16, used FP32 with a batch size of one, and calculated image-wise RGB PSNR and SSIM on rounded 8-bit results. Timing covers synchronized GPU forward passes only. Peak allocation is measured by PyTorch. Different resolutions make runtime comparisons task-specific.':
      '图片居中裁剪至宽高均为 16 的倍数，以 FP32 逐张推理。对舍入后的 8 位 RGB 结果逐图计算 PSNR 和 SSIM。计时只覆盖同步 GPU 前向传播。峰值显存由 PyTorch 测量。不同分辨率影响跨任务耗时比较。',
    'The viewer uses saved predictions. Only the Paper column comes from Table 5. Noise draws, preprocessing and evaluation code can affect agreement. For each image we use the corresponding clean target, including for the synthetic noise experiments.':
      '页面使用已保存的预测。仅论文列取自表 5。噪声采样、预处理和评测代码都会影响结果。所有实验均使用相应的干净参考图，包括合成噪声实验。',
    'Evaluation summary ↓': '评测汇总 ↓',
    'Paired experiment   /   BSD68 × Rain100L': '配对实验 / BSD68 × Rain100L',
    'One photograph, two degradations': '同一张照片，两种退化',
    'We found 24 distinct clean images shared by both test sets. Compare Gaussian noise (σ = 25) and synthetic rain on exactly the same pixels. Both sets of results use the same AdaIR-5D weights.':
      '两个测试集共有 24 张不同的干净图。可对比完全相同像素上加入高斯噪声（σ = 25）和合成雨的结果。两组使用相同的 AdaIR-5D 权重。',
    'Reveal degraded inputs': '显示退化输入',
    'Download all 24 pairs ↓': '下载全部 24 对 ↓',
    'Across all matched images': '全部配对图像',
    Degradation: '退化类型',
    'Input PSNR': '输入 PSNR',
    'Output PSNR': '输出 PSNR',
    'Input SSIM': '输入 SSIM',
    'Output SSIM': '输出 SSIM',
    'We compared the clean RGB arrays after cropping and removed one duplicate, keeping rain-003 over rain-004. Scores are image-wise means over 24 unique targets. PSNR is in dB. Rain and noise have different starting severities, so these scores do not rank task difficulty.':
      '我们比较裁剪后的干净 RGB 数组，去重时保留 rain-003，移除 rain-004。结果为 24 张参考图的逐图均值，PSNR 单位为 dB。雨与噪声的初始强度不同，不能据此排序任务难度。',
    '03   /   FREQUENCY LAB': '03 / 频域实验室',
    'When does the mask become empty?': '掩码何时为空？',
    'Across 1,014 runs, the first two decoder blocks always produced empty low-frequency masks. Only 48 runs retained any low frequencies in the third block.':
      '在 1,014 次运行中，前两个解码块的低频掩码始终为空。仅 48 次运行的第三块保留了低频。',
    'Each run records three blocks. Runs include repeated scenes under different conditions. An empty mask can still yield a nonzero attention output.':
      '每次运行记录三个块。同一场景在不同条件下会重复出现。空掩码仍可能产生非零注意力输出。',
    'Inspect the decoder ↓': '查看解码器 ↓',
    'Nonempty masks per block': '各块非空掩码数量',
    'Same view, different resolution': '相同视角，不同分辨率',
    'We resized a fixed crop of the glass towers. In block 3, the learned factors barely moved. Rounding the radii down to whole bins changed the central mask from empty to 2 × 2. Select a size to inspect the recorded features.':
      '将玻璃楼的固定裁剪区域缩放至不同尺寸。第三块学习到的系数变化很小，取整会改变掩码的大小。',
    'White squares show retained bins in the central 16 × 16 region. Energy is measured across all projected channels. Resized crops are separate from the full-image benchmark.':
      '白色方格表示中心区域保留的频点。能量按整个特征频谱计算。',
    'Follow-up   /   Two scenes, nine sizes': '补充实验 / 两个场景，九种尺寸',
    'All 54 mask records ↓': '全部 54 条掩码记录 ↓',
    'Where does the first jump occur?': '首次跳变发生在哪里？',
    'Both scenes first retain four bins at 512 px in this sweep. The tower crop holds more energy in those bins than the bowling alley. The threshold depends on the feature size and learned factors.':
      '本次扫描中，两个场景均在 512 像素首次保留四个频点。楼房在这些频点上的能量占比更大。阈值取决于特征尺寸和学习到的系数。',
    'Input side length': '输入边长',
    'Block 3 low-frequency energy. Lines connect sampled sizes only. These 18 follow-up runs include six repeat checks and are separate from the 1,014-run analysis above.':
      '第三块低频能量。连线仅连接采样尺寸。18 次补充运行含六次重复验证，独立于上述 1,014 次运行。',
    'Explore 50 recorded conditions': '探索 50 种已记录条件',
    Experiment: '实验',
    Scene: '场景',
    'Compare with reference': '与参考图对比',
    'MODEL TRACES': '模型记录',
    'Inside the decoder': '深入解码器',
    '01   Shifted spectrum': '01 平移后频谱',
    '02   Mask · center 16 × 16': '02 掩码 · 中心 16 × 16',
    '03   Low guide': '03 低频引导',
    '04   High guide': '04 高频引导',
    'Same vase · change degradation': '同一花瓶 · 切换退化',
    'Inspect the resolution probe': '查看分辨率实验',
    'How to read these features': '如何理解这些特征',
    'Each block resizes the original RGB image and projects it into C channels. Global pooling and a small network produce two sigmoid factors. The released code uses vertical radius floor(floor(H / 128) × α) and horizontal radius floor(floor(W / 128) × β). The centered rectangle has half-open bounds and is shared by all channels.':
      '每个块调整原始 RGB 图大小并投影到 C 个通道。全局池化和小网络生成两个 sigmoid 系数。公开代码中，垂直半径为 floor(floor(H / 128) × α)，水平半径为 floor(floor(W / 128) × β)。中心矩形使用半开区间，所有通道共享。',
    'White cells mark the actual low band. The low-energy fraction sums |F|² inside the mask across all channels and divides by total spectral energy. The spectrum uses log-compressed mean magnitude. Guides are channel means of |IFFT|, independently scaled for display, before cross-attention. Their magnitudes cannot be added to recover the original signed features.':
      '白色格子标记实际低频带。低频能量占比为所有通道掩码内的幅值平方和除以总频谱能量。频谱显示对数压缩后的平均幅值。引导图显示交叉注意力前逆变换幅值的通道均值，独立缩放，无法直接相加恢复带符号的原始特征。',
    'We also recorded the low-guide cross-attention for four inputs (BSD68 227092, Rain100L 050, LOL 669 and SOTS 0073). All 12 low guides were zero. A zero query produced uniform attention weights, yet the value stream still carried decoder information. Output RMS ranged from 0.051 to 2.520.':
      '我们还记录了四个输入（BSD68 227092、Rain100L 050、LOL 669 和 SOTS 0073）的低频引导交叉注意力。12 个低频引导均为零。零查询产生均匀注意力权重，但值分支仍携带解码器信息。输出均方根为 0.051 至 2.520。',
    'Open full binary mask ↗': '打开完整二值掩码 ↗',
    'Attention measurements ↓': '注意力测量 ↓',
    'FREQUENCY LAB   /   02': '频域实验室 / 02',
    'Separate structure from detail': '分离结构与细节',
    'Use the current input’s central grayscale crop. This browser FFT uses a symmetric, adjustable rectangle. It does not change AdaIR or run a new model prediction.':
      '使用当前输入的中心灰度裁剪。浏览器 FFT 采用可调对称矩形，不会更改 AdaIR 或运行新预测。',
    'Input for this experiment': '实验输入',
    'View model trace ↑': '查看模型记录 ↑',
    'Grayscale · 256 × 256': '灰度 · 256 × 256',
    'Drag the spectrum to resize the mask': '拖动频谱调整掩码',
    'Low pass · intensity': '低通 · 强度',
    'High pass · signed, 3× gain': '高通 · 带符号，3 倍增益',
    'Horizontal radius': '水平半径',
    'Vertical radius': '垂直半径',
    'Radii are measured in frequency bins. Zero on both axes keeps only the mean. Mid-gray in the high pass represents zero. The reconstruction check uses unclipped signed values.':
      '半径以频点为单位。双轴为零时仅保留均值。高通图的中灰色代表零。重建检查使用未裁剪的带符号值。',
    '04   /   ROBUSTNESS STUDY': '04 / 鲁棒性研究',
    'How much noise can AdaIR remove?': 'AdaIR 能去除多强的噪声？',
    'One fixed Gaussian draw per BSD68 image, scaled to seven strengths. Each point is a mean over the same 68 images. Select a noise level to compare the same photograph below. The curve shows dataset means.':
      'BSD68 每张图固定一次高斯噪声采样并缩放至七种强度。曲线各点为相同 68 张图的均值。选择噪声强度可在下方对比同一张照片。',
    '● Input': '● 输入',
    'BSD68 example': 'BSD68 示例',
    'Inspect this input in the lab ↗': '在实验室查看该输入 ↗',
    'When degradations overlap': '多种退化叠加时',
    'We added Gaussian noise to the same rainy, hazy and low-light inputs. Δ compares the restored output against the model’s output without extra noise. Select a row to see an example.':
      '在相同的雨、雾和低光图上添加高斯噪声。Δ 为相对未额外加噪时复原结果的变化。选择一行查看示例。',
    'Test set': '测试集',
    'Added σ': '额外噪声 σ',
    'Output PSNR (dB)': '输出 PSNR (dB)',
    'Download aggregate scores ↓': '下载汇总指标 ↓',
    'RGB metrics on saved 8-bit outputs. SOTS-Outdoor uses 100 evenly spaced samples. BSD68, Rain100L and LOL-v1 use their full test sets. σ = 0 on BSD68 is a clean-input control, so the input PSNR is infinite and omitted.':
      '按保存的 8 位输出计算 RGB 指标。SOTS-Outdoor 等间隔抽取 100 张图，其他三组使用完整测试集。BSD68 的 σ = 0 为干净输入对照，输入 PSNR 为无穷大，故省略。',
    LIMITATIONS: '局限性',
    'Where restoration falls short': '复原效果欠佳的场景',
    'Cite the original paper': '引用原论文',
    'Copy BibTeX': '复制 BibTeX',
    'This is an independent course reproduction of the ICLR 2025 paper by Cui et al. The original authors provided the model and weights. The interactive analyses, diagrams and evaluation on this page were prepared for the course project.':
      '本项目为 Cui 等人 ICLR 2025 论文的独立课程复现。模型与权重由原作者提供。交互分析、图示与评测由课程项目小组制作。',
    'Data, credits and resources': '数据、致谢与资源',
    'Evaluation images come from BSD68 (color), Rain100L, RESIDE SOTS-Outdoor, GoPro and LOL-v1. See the':
      '评测图像来自 BSD68（彩色）、Rain100L、RESIDE SOTS-Outdoor、GoPro 与 LOL-v1。请参考',
    'authors’ data guide': '作者的数据指南',
    'for dataset sources. Visual references for the presentation include': '获取数据来源。视觉设计参考',
    and: '及',
    '3,042 mask records ↓': '3,042 条掩码记录 ↓',
    'Experiment scores ↓': '实验分数 ↓',
    'AdaIR · ICLR 2025 reproduction': 'AdaIR · ICLR 2025 复现',
    'Back to top ↑': '返回顶部 ↑',
  };
  function translate(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement?.closest('script,style,pre,code')) return;
      const key = node.data.trim();
      if (!originals.has(node)) originals.set(node, node.data);
      if (Object.hasOwn(labels, key)) node.data = node.data.replace(key, labels[key]);
      else if (node.parentElement?.matches('#replica .coverage')) {
        node.data = node.data.replace(/^Full · /, '全量 · ').replace(/^Sample · /, '抽样 · ');
      } else if (node.parentElement?.matches('#bench button') && key.endsWith(' ↗')) {
        const task = key.slice(0, -2);
        if (Object.hasOwn(labels, task)) node.data = labels[task] + ' ↗';
      } else if (node.parentElement?.id === 'stepText') {
        const nums = key.match(/\d+(?:\.\d+)?/g);
        if (key.startsWith('The center retains') && nums?.length === 1)
          node.data =
            '中心保留了 ' +
            nums[0] +
            '% 的频谱能量。剩余区域提供高频引导。两个引导在计算注意力前回到空间域。';
        if (key.startsWith('AdaIR resizes') && nums?.length === 5)
          node.data =
            'AdaIR 调整退化输入的尺寸并投影到 96 个通道。学习到的 α = ' +
            nums[1] +
            '、β = ' +
            nums[2] +
            ' 对应的整数半径为 ' +
            nums[3] +
            ' 和 ' +
            nums[4] +
            '。图中放大展示中心掩码。';
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) node.childNodes.forEach(translate);
  }
  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(translate);
  });
  link.onclick = () => {
    const zh = document.documentElement.lang === 'en';
    observer.disconnect();
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    if (zh) translate(document.body);
    else restore(document.body);
    link.querySelector('span').textContent = zh ? 'English' : '中文';
    link.lang = zh ? 'en' : 'zh-CN';
    if (zh) observer.observe(document.body, { childList: true, subtree: true });
  };
})();
