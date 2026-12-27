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
  const scopes = {all: 'All images', drops: 'Either score fell', saved: 'With image comparisons'};
  options(scope, [...groups].filter(([, rows]) => rows.length).map(([id, rows]) =>
    [id, (scopes[id] || sets[id]) + ' (' + rows.length + ')']));

  const metrics = {
    psnr_db: {name: 'PSNR', label: 'PSNR (dB)', digits: 2, step: 10},
    ssim: {name: 'SSIM', label: 'SSIM', digits: 4, step: 0.2}
  };
  let metric = 'psnr_db', rows = [];
  let selected = IMAGE_SCORES.find(row => key(row) === 'derain/rain-024') || IMAGE_SCORES[0];
  const gain = row => row['gain_' + metric];
  const ascending = (a, b) => gain(a) - gain(b);
  const signed = (value, digits) => (value > 0 ? '+' : '') + fixed(value, digits);
  const dots = new Map();

  function inspect(row) {
    dots.get(selected)?.classList.remove('selected');
    selected = row;
    dots.get(row).classList.add('selected');
    picker.value = key(row);
    $('gainRank').textContent = (picker.selectedIndex + 1) + ' / ' + rows.length;
    $('gainSet').textContent = sets[row.task] + ' · ' + row.id;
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
      link.textContent = 'View input, restoration and target';
      link.onclick = () => failure(exception);
    } else {
      link.href = '#demo';
      link.textContent = 'Compare in the demo';
      link.onclick = () => display(row.task, sample);
    }
    if (link.hidden) return;
    const assets = group(row.task)[sample]?.assets;
    for (const [file, title] of [['input', 'Input'], ['restored', 'AdaIR'], ['target', 'Target']]) {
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

  function browse(preferred = selected) {
    rows = [...groups.get(scope.value)].sort(ascending);
    $('gainOrder').textContent = 'Image by ' + metrics[metric].name + ' gain, lowest first';
    options(picker, rows.map(row => [key(row), row.id]));
    const visible = new Set(rows);
    for (const [record, dot] of dots) dot.classList.toggle('muted', !visible.has(record));
    inspect(visible.has(preferred) ? preferred : rows[0]);
  }

  // Keep the exact horizontal position. Stack nearby scores on alternate sides
  // of the centre line, reusing a lane once its last dot is far enough away.
  function pack(track) {
    const width = track.clientWidth, spacing = width < 350 ? 5 : 7;
    const lanes = [];
    for (const dot of track.querySelectorAll('.gain-dot')) {
      const x = parseFloat(dot.style.left) * width / 100;
      let lane = lanes.findIndex(last => x - last >= spacing);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = x;
      const offset = lane % 2 ? -(lane + 1) / 2 : lane / 2;
      dot.style.top = 'calc(50% + ' + (offset * spacing) + 'px)';
    }
    track.style.minHeight = Math.max(34, lanes.length * spacing + 14) + 'px';
    track.style.setProperty('--diameter', (spacing - 1) + 'px');
  }

  // Observe the outer width only. Changing a lane's height must not trigger a repack.
  let plotWidth = 0;
  new ResizeObserver(() => {
    if (plotWidth === plot.clientWidth) return;
    plotWidth = plot.clientWidth;
    plot.querySelectorAll('.gain-track').forEach(pack);
  }).observe(plot);

  function draw() {
    dots.clear();
    const {label, digits, step} = metrics[metric];
    const values = IMAGE_SCORES.map(gain);
    const start = Math.min(-1, Math.floor(Math.min(...values) / step));
    const end = Math.max(1, Math.ceil(Math.max(...values) / step));
    const position = v => ((v / step - start) / (end - start) * 100) + '%';
    plot.innerHTML = '<div class="gain-head"><span>Test set</span><span>' + label +
      ' gain</span><span>Median</span><span>Improved</span></div>';
    const axis = document.createElement('div');
    axis.className = 'gain-axis';
    for (let i = start; i <= end; i++) {
      const tick = document.createElement('span');
      tick.style.left = position(i * step);
      tick.textContent = Number((i * step).toFixed(1));
      axis.append(tick);
    }
    plot.style.setProperty('--zero', position(0));
    plot.style.setProperty('--step', 100 / (end - start) + '%');

    for (const {task} of EVALS) {
      const sorted = [...groups.get(task)].sort(ascending);
      const n = sorted.length, mid = Math.floor(n / 2);
      const median = n % 2 ? gain(sorted[mid]) : (gain(sorted[mid - 1]) + gain(sorted[mid])) / 2;
      const row = document.createElement('div');
      row.className = 'gain-row';
      row.dataset.task = task;
      row.innerHTML = '<strong>' + sets[task] + '</strong><div class="gain-track" aria-hidden="true"></div>' +
        '<span class="gain-median">' + signed(median, digits) + '</span>' +
        '<span class="gain-count">' + sorted.filter(r => gain(r) > 0).length + ' / ' + n + '</span>';
      const track = row.querySelector('.gain-track');
      for (const record of sorted) {
        const dot = document.createElement('span');
        dot.className = 'gain-dot' + (gain(record) < 0 ? ' drop' : '');
        dot.dataset.id = record.id;
        dot.title = record.id + ' · ' + signed(gain(record), digits);
        dot.style.left = position(gain(record));
        track.append(dot);
        dots.set(record, dot);
      }
      // Sparse rows and small screens need a larger hit area than the dots.
      track.onclick = event => {
        let nearest, distance = 16;
        for (const record of sorted) {
          const box = dots.get(record).getBoundingClientRect();
          const d = Math.hypot(box.x + box.width / 2 - event.clientX, box.y + box.height / 2 - event.clientY);
          if (d < distance) { nearest = record; distance = d; }
        }
        if (!nearest) return;
        if (rows.includes(nearest)) inspect(nearest);
        else {
          scope.value = 'all';
          browse(nearest);
        }
      };
      plot.append(row);
    }
    plot.append(axis);
    plotWidth = plot.clientWidth;
    plot.querySelectorAll('.gain-track').forEach(pack);
    browse();
  }

  for (const button of $('gainMode').children) {
    button.onclick = () => {
      metric = button.dataset.metric;
      for (const b of $('gainMode').children) b.setAttribute('aria-pressed', b === button);
      draw();
    };
  }
  scope.onchange = () => browse();
  picker.onchange = () => inspect(rows[picker.selectedIndex]);
  $('gainPrev').onclick = () => inspect(rows[(picker.selectedIndex + rows.length - 1) % rows.length]);
  $('gainNext').onclick = () => inspect(rows[(picker.selectedIndex + 1) % rows.length]);
  draw();
})();
