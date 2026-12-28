(() => {
  'use strict';
  const plot = $('gainPlot'), scope = $('gainScope'), picker = $('gainImage');
  const key = row => row.task + '/' + row.id;
  const samples = new Map(SAMPLES.map(row => [key(row), group(row.task).indexOf(row)]));
  const exceptions = new Map(FAILURES.map((row, i) => [key(row), i]));
  const groups = new Map([
    ['all', IMAGE_SCORES],
    ['drops', IMAGE_SCORES.filter(row => row.gain_psnr_db < 0 || row.gain_ssim < 0)],
    ['saved', IMAGE_SCORES.filter(row => samples.has(key(row)) || exceptions.has(key(row)))]
  ]);
  for (const {task} of EVALS) groups.set(task, IMAGE_SCORES.filter(row => row.task === task));

  const setName = task => task === 'denoise_25' ? 'BSD68 σ=25' : sets[task];
  const t = (en, zh) => document.documentElement.lang.startsWith('zh') ? zh : en;
  const count = n => n.toLocaleString('en-US');
  const drops = groups.get('drops');
  const improved = count(IMAGE_SCORES.filter(r => r.gain_psnr_db > 0 && r.gain_ssim > 0).length);
  const total = count(IMAGE_SCORES.length), lost = count(drops.length);
  const psnr = count(drops.filter(r => r.gain_psnr_db < 0).length);
  const ssim = count(drops.filter(r => r.gain_ssim < 0).length);
  const both = count(drops.filter(r => r.gain_psnr_db < 0 && r.gain_ssim < 0).length);
  const illustrated = count(drops.filter(r => exceptions.has(key(r))).length);

  function describe() {
    $('gainSummary').textContent = t(
      `Both scores rose on ${improved} of ${total} images. Among the ${lost} exceptions, PSNR fell on ${psnr} images, SSIM on ${ssim} and both on ${both}.`,
      `${total} 张图像中，${improved} 张的两项指标均提升。其余 ${lost} 张中，${psnr} 张 PSNR 下降，${ssim} 张 SSIM 下降，${both} 张两项均下降。`);
    $('gainAvailability').textContent = t(
      `Comparisons are available for ${samples.size} demo images and ${illustrated} of the ${lost} images with a drop.`,
      `可查看对照图的有 ${samples.size} 张演示图像和 ${lost} 张指标下降图像中的 ${illustrated} 张。`);
    $('gainExamples').textContent = t(
      `These ${illustrated} examples come from the ${lost} images where PSNR or SSIM fell.`,
      `以下 ${illustrated} 个示例选自 PSNR 或 SSIM 下降的 ${lost} 张图像。`);

    const scopes = {all: t('All images', '全部图像'), drops: t('Either score fell', '任一指标下降'),
      saved: t('With image comparisons', '有对照图')};
    const previous = scope.value || 'all';
    options(scope, [...groups].filter(([, rows]) => rows.length).map(([id, rows]) =>
      [id, (scopes[id] || setName(id)) + ' (' + count(rows.length) + ')']));
    scope.value = previous;
  }

  const metrics = {
    psnr_db: {name: 'PSNR', label: 'PSNR (dB)', digits: 2, binsPerUnit: 1, binsPerTick: 10},
    ssim: {name: 'SSIM', label: 'SSIM', digits: 4, binsPerUnit: 40, binsPerTick: 8}
  };
  let metric = 'psnr_db', rows = [];
  let selected = IMAGE_SCORES.find(row => key(row) === 'derain/rain-024') || IMAGE_SCORES[0];
  const gain = row => row['gain_' + metric];
  const ascending = (a, b) => gain(a) - gain(b);
  const signed = (value, digits) => (value > 0 ? '+' : '') + fixed(value, digits);
  const binFor = new Map(), bins = new Map();

  function inspect(row) {
    plot.querySelector('.selected')?.classList.remove('selected');
    selected = row;
    const bar = binFor.get(row);
    bar.classList.add('selected');
    $('gainBinInfo').textContent = bar.title;
    picker.value = key(row);
    $('gainRank').textContent = count(picker.selectedIndex + 1) + ' / ' + count(rows.length);
    $('gainSet').textContent = setName(row.task) + ' · ' + row.id;
    $('gainScores').replaceChildren();
    for (const [field, {label, digits}] of Object.entries(metrics)) {
      const tr = $('gainScores').insertRow();
      tr.insertCell().textContent = label;
      tr.insertCell().textContent = fixed(row['input_' + field], digits);
      tr.insertCell().textContent = fixed(row['restored_' + field], digits);
      const delta = tr.insertCell();
      delta.textContent = signed(row['gain_' + field], digits);
      delta.classList.toggle('drop', row['gain_' + field] < 0);
    }

    const link = $('gainLink'), preview = $('gainPreview'), id = key(row);
    const sample = samples.get(id), exception = exceptions.get(id);
    preview.replaceChildren();
    link.hidden = sample === undefined && exception === undefined;
    $('gainMissing').hidden = !link.hidden;
    if (link.hidden) {
      link.removeAttribute('href');
      link.onclick = null;
    } else if (exception !== undefined) {
      link.href = '#limits';
      link.textContent = t('View input, restoration and target', '查看输入图、复原图和参考图');
      link.onclick = () => failure(exception);
    } else {
      link.href = '#demo';
      link.textContent = t('Compare in the demo', '在演示中对比');
      link.onclick = () => display(row.task, sample);
    }
    if (link.hidden) return;
    const assets = group(row.task)[sample]?.assets;
    for (const [file, title] of [['input', t('Input', '输入')], ['restored', 'AdaIR'], ['target', t('Target', '参考图')]]) {
      const figure = document.createElement('figure'), image = new Image();
      image.loading = 'lazy';
      image.alt = title + ' for ' + row.id;
      image.src = assets ? assets[file] : 'limits/' + row.id + '/' + file + '.png';
      const caption = document.createElement('figcaption');
      caption.textContent = title;
      figure.append(image, caption);
      preview.append(figure);
    }
  }

  function browse() {
    rows = [...groups.get(scope.value)].sort(ascending);
    const {name} = metrics[metric];
    $('gainOrder').textContent = t(name + ' gain, lowest first', name + ' 增益从低到高');
    options(picker, rows.map(row => [key(row), row.id]));
    const visible = new Set(rows);
    for (const [bar, records] of bins) {
      const matches = records.filter(record => visible.has(record));
      bar.dataset.matches = matches.length;
      bar.disabled = !matches.length;
      const n = records.length, m = matches.length;
      const label = scope.value === 'all'
        ? t(n + (n === 1 ? ' image' : ' images'), n + ' 张')
        : t(`${m} of ${n} in filter`, `${n} 张中有 ${m} 张符合筛选条件`);
      bar.title = bar.dataset.range + ' · ' + label;
      bar.onclick = () => inspect(matches[(matches.indexOf(selected) + 1) % matches.length]);
    }
    inspect(visible.has(selected) ? selected : rows[0]);
  }

  function draw() {
    bins.clear();
    binFor.clear();
    // Integer bin indices keep the two sides of zero separate, including tiny negative gains.
    const {label, digits, binsPerUnit, binsPerTick} = metrics[metric];
    const index = record => Math.floor(gain(record) * binsPerUnit);
    const indices = IMAGE_SCORES.map(index);
    const start = Math.min(-1, Math.floor(Math.min(...indices) / binsPerTick)) * binsPerTick;
    const end = Math.max(1, Math.ceil((Math.max(...indices) + 1) / binsPerTick)) * binsPerTick;
    const position = i => (i - start) / (end - start) * 100 + '%';
    plot.innerHTML = '<div class="gain-head"><span>' + t('Test set', '测试集') + '</span><span>' +
      label + t(' gain', ' 增益') + '</span><span>' + t('Median', '中位数') +
      '</span><span>' + t('Improved', '提升数') + '</span></div>';
    const axis = document.createElement('div');
    axis.className = 'gain-axis';
    for (let i = start; i <= end; i += binsPerTick) {
      const tick = document.createElement('span');
      tick.style.left = position(i);
      tick.textContent = i / binsPerUnit;
      axis.append(tick);
    }
    plot.style.setProperty('--zero', position(0));
    plot.style.setProperty('--step', 100 * binsPerTick / (end - start) + '%');
    plot.style.setProperty('--bins', end - start);

    for (const {task} of EVALS) {
      const sorted = [...groups.get(task)].sort(ascending);
      const n = sorted.length, mid = Math.floor(n / 2);
      const median = n % 2 ? gain(sorted[mid]) : (gain(sorted[mid - 1]) + gain(sorted[mid])) / 2;
      const row = document.createElement('div');
      row.className = 'gain-row';
      row.dataset.task = task;
      row.innerHTML = '<strong>' + setName(task) + '</strong><div class="gain-track"></div>' +
        '<span class="gain-median">' + signed(median, digits) + '</span>' +
        '<span class="gain-count">' + count(sorted.filter(r => gain(r) > 0).length) + ' / ' + count(n) + '</span>';

      const track = row.querySelector('.gain-track');
      const buckets = Array.from({length: end - start}, () => []);
      for (const record of sorted) buckets[index(record) - start].push(record);
      const peak = Math.max(...buckets.map(bucket => bucket.length));
      buckets.forEach((records, i) => {
        if (!records.length) return;
        const bar = document.createElement('button');
        bar.className = 'gain-bin' + (i + start < 0 ? ' loss' : '');
        bar.tabIndex = -1; // The adjacent select and arrow buttons cover every image by keyboard.
        bar.style.gridColumn = i + 1;
        bar.style.setProperty('--height', (100 * records.length / peak) + '%');
        bar.dataset.count = records.length;
        const from = (start + i) / binsPerUnit, to = (start + i + 1) / binsPerUnit;
        bar.dataset.range = setName(task) + ' · ' + from + ' ≤ Δ' + metrics[metric].name + ' < ' + to +
          (metric === 'psnr_db' ? ' dB' : '');
        track.append(bar);
        bins.set(bar, records);
        for (const record of records) binFor.set(record, bar);
      });
      plot.append(row);
    }
    plot.append(axis);
    browse();
  }

  for (const button of $('gainMode').children) {
    button.onclick = () => {
      metric = button.dataset.metric;
      for (const b of $('gainMode').children) b.setAttribute('aria-pressed', b === button);
      draw();
    };
  }
  scope.onchange = browse;
  picker.onchange = () => inspect(rows[picker.selectedIndex]);
  $('gainPrev').onclick = () => inspect(rows[(picker.selectedIndex + rows.length - 1) % rows.length]);
  $('gainNext').onclick = () => inspect(rows[(picker.selectedIndex + 1) % rows.length]);
  function render() {
    describe();
    draw();
  }
  new MutationObserver(render).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  render();
})();
