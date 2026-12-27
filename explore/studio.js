'use strict';
const el = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let zh = params.get('lang') === 'zh';
try {
  if (!params.has('lang')) zh = localStorage.getItem('adair-lang') === 'zh';
} catch {}
const t = (en, cn) => (zh ? cn : en);
const tasks = {
  enhance: ['Low light', '低光增强'],
  denoise_25: ['Denoising', '去噪'],
  derain: ['Deraining', '去雨'],
  dehaze: ['Dehazing', '去雾'],
  deblur: ['Deblurring', '去模糊'],
};
const taskName = (item) => t(...tasks[item.task]);
const asset = (item, key) => '../' + item.assets[key];
function translate() {
  document.documentElement.lang = t('en', 'zh-CN');
  document.querySelectorAll('[data-zh]').forEach((node) => {
    node.dataset.en ??= node.textContent;
    node.textContent = t(node.dataset.en, node.dataset.zh);
  });
  for (const [i, item] of SAMPLES.entries()) {
    el('sample').options[i].text = taskName(item) + ' · ' + item.id;
  }
  el('sample').value = String(selected);
}
function figure(parent, name) {
  const f = document.createElement('figure'),
    c = document.createElement('canvas');
  const label = document.createElement('figcaption');
  label.textContent = name;
  f.append(c, label);
  parent.append(f);
  return c;
}
function imageAt(src) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function errorMessage() {
  el('message').textContent =
    location.protocol === 'file:'
      ? t(
          'For pixel access, run python -m http.server in the project folder and open http://localhost:8000/explore/',
          '像素读取需要本地服务。在项目目录运行 python -m http.server 并打开 http://localhost:8000/explore/',
        )
      : t('Cannot read the image. Check the file and retry.', '无法读取图片，请检查文件后重试。');
}

// Use original RGB triplets only. Never use thumbnails to compute metrics.
let selected = Math.max(
  0,
  SAMPLES.findIndex((s) => s.id === params.get('sample')),
);
SAMPLES.forEach((s, i) => el('sample').add(new Option(s.id, i)));
const heat = el('heat'),
  ctx = heat.getContext('2d');
let current,
  box,
  start,
  request = 0;
const names = () => [t('Input', '输入'), t('Restored', '复原'), t('Reference', '参考')];
function measure(images) {
  const w = images[0].naturalWidth,
    h = images[0].naturalHeight;
  const buf = canvas(w, h).getContext('2d', { willReadFrequently: true });
  const [a, b, g] = images.map((im) => {
    if (im.naturalWidth !== w || im.naturalHeight !== h) throw Error('Size mismatch');
    buf.drawImage(im, 0, 0);
    return buf.getImageData(0, 0, w, h).data;
  });
  const layer = canvas(w, h),
    lc = layer.getContext('2d'),
    pixels = lc.createImageData(w, h);
  const gain = new Float32Array(w * h),
    err = new Float32Array(w * h);
  const counts = [0, 0, 0],
    sums = [0, 0],
    sizes = [0, 0];
  const luma = (i) => 0.299 * g[i] + 0.587 * g[i + 1] + 0.114 * g[i + 2];
  for (let j = 0; j < w * h; j++) {
    const i = j * 4;
    let input = 0,
      output = 0;
    for (let k = i; k < i + 3; k++) {
      input += Math.abs(a[k] - g[k]);
      output += Math.abs(b[k] - g[k]);
    }
    const d = (input - output) / 3;
    gain[j] = d;
    err[j] = output / 3;
    const group = d > 1 ? 0 : d < -1 ? 2 : 1;
    counts[group]++;
    const edge = Number(
      (j % w !== 0 && Math.abs(luma(i) - luma(i - 4)) >= 20) ||
        (j >= w && Math.abs(luma(i) - luma(i - 4 * w)) >= 20),
    );
    sizes[edge]++;
    sums[edge] += d;
    if (group !== 1) {
      pixels.data[i] = d > 0 ? 0 : 255;
      pixels.data[i + 1] = d > 0 ? 255 : 64;
      pixels.data[i + 2] = d > 0 ? 165 : 45;
      pixels.data[i + 3] = Math.min(255, 48 + (Math.abs(d) * 207) / 32);
    }
  }
  lc.putImageData(pixels, 0, 0);
  return { images, w, h, a, b, g, layer, gain, err, counts, sums, sizes };
}
async function openMap() {
  const ticket = ++request;
  const s = SAMPLES[selected];
  if (current?.item !== s) {
    current = null;
    start = null;
    ctx.clearRect(0, 0, heat.width, heat.height);
    for (const id of ['crops', 'region', 'edges', 'pixel', 'better', 'same', 'worse'])
      el(id).replaceChildren();
    try {
      const images = await Promise.all(['input', 'restored', 'target'].map((k) => imageAt(asset(s, k))));
      if (ticket !== request) return;
      current = { ...measure(images), item: s };
      heat.width = current.w;
      heat.height = current.h;
      box = null;
      const coords = params.get('box')?.split(',').map(Number);
      if (s.id === params.get('sample') && coords?.length === 4 && coords.every(Number.isInteger)) {
        const [x, y, w, h] = coords;
        if (x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= current.w && y + h <= current.h)
          box = { x, y, w, h };
      }
    } catch {
      if (ticket === request) errorMessage();
      return;
    }
  }
  const { counts, w, h, sums, sizes } = current;
  const labels = [t('Improved', '改善'), t('Stable', '基本不变'), t('Worse', '恶化')];
  ['better', 'same', 'worse'].forEach(
    (id, i) => (el(id).textContent = labels[i] + ' ' + ((100 * counts[i]) / (w * h)).toFixed(1) + '%'),
  );
  const mean = (i) => (sizes[i] ? (sums[i] / sizes[i]).toFixed(2) : '—');
  el('edges').textContent =
    t('Mean gain · edges ', '平均增益 · 边缘 ') + mean(1) + t(' / non-edges ', ' / 非边缘 ') + mean(0);
  el('pixel').textContent = '';
  if (box) draw();
  else resetBox();
}
function resetBox() {
  if (!current) return;
  box = { x: Math.floor(current.w / 2) - 64, y: Math.floor(current.h / 2) - 64, w: 128, h: 128 };
  draw();
}
function draw(preview = false) {
  if (!current) return;
  const { images, layer, a, b, g, w } = current;
  ctx.drawImage(images[1], 0, 0);
  ctx.globalAlpha = el('opacity').value / 100;
  ctx.drawImage(layer, 0, 0);
  ctx.globalAlpha = 1;
  for (const [color, size] of [
    ['black', 5],
    ['white', 2],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
  }
  if (preview) return;
  el('crops').replaceChildren();
  images.forEach((im, i) => {
    const c = figure(el('crops'), names()[i]);
    c.width = box.w;
    c.height = box.h;
    c.getContext('2d').drawImage(im, -box.x, -box.y);
  });
  function psnr(src) {
    let sum = 0;
    for (let y = box.y; y < box.y + box.h; y++) {
      let i = 4 * (y * w + box.x);
      for (let end = i + 4 * box.w; i < end; i += 4)
        for (let k = i; k < i + 3; k++) sum += (src[k] - g[k]) ** 2;
    }
    return sum ? (10 * Math.log10((255 ** 2 * box.w * box.h * 3) / sum)).toFixed(2) : '∞';
  }
  el('region').textContent = box.w + ' × ' + box.h + ' · PSNR ' + psnr(a) + ' → ' + psnr(b) + ' dB';
}
el('worst').onclick = () => {
  if (!current) return;
  const { w, h, err } = current;
  let max = -1;
  for (let y = 0; y < h; y += 64)
    for (let x = 0; x < w; x += 64) {
      const tw = Math.min(64, w - x),
        th = Math.min(64, h - y);
      let sum = 0;
      for (let dy = 0; dy < th; dy++) for (let dx = 0; dx < tw; dx++) sum += err[(y + dy) * w + x + dx];
      if (sum / (tw * th) > max) {
        max = sum / (tw * th);
        box = { x, y, w: tw, h: th };
      }
    }
  draw();
};
function point(e) {
  const r = heat.getBoundingClientRect();
  const limit = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
  return [
    limit((e.clientX - r.left) / r.width, heat.width),
    limit((e.clientY - r.top) / r.height, heat.height),
  ];
}
heat.onpointerdown = (e) => {
  if (!current || !e.isPrimary) return;
  heat.setPointerCapture(e.pointerId);
  start = point(e);
};
heat.onpointermove = (e) => {
  if (!current || !e.isPrimary) return;
  const [x, y] = point(e),
    i = y * current.w + x;
  const d = current.gain[i],
    v = current.err[i];
  el('pixel').textContent =
    '(' + x + ', ' + y + ') · MAE ' + (v + d).toFixed(2) + ' → ' + v.toFixed(2) + ' · Δ ' + d.toFixed(2);
  if (start) {
    box = {
      x: Math.min(start[0], x),
      y: Math.min(start[1], y),
      w: 1 + Math.abs(x - start[0]),
      h: 1 + Math.abs(y - start[1]),
    };
    draw(true);
  }
};
heat.onlostpointercapture = () => {
  start = null;
  draw();
};
el('reset').onclick = resetBox;
el('opacity').oninput = () => draw(true);
el('sample').onchange = (e) => {
  selected = Number(e.target.value);
  openMap();
};

// Balance tasks before shuffling so each participates in exactly two rounds.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
let deck = [],
  answers = [],
  round = 0,
  trial = 0;
function restart() {
  deck = shuffle(
    Object.keys(tasks).flatMap((task) => shuffle(SAMPLES.filter((s) => s.task === task)).slice(0, 2)),
  ).map((item) => ({ item, restored: Math.floor(Math.random() * 2) }));
  answers = [];
  round = 0;
  blind();
}
async function blind() {
  const ticket = ++trial,
    ref = el('mode').value === 'target';
  const done = round === deck.length,
    revealed = answers.length > round;
  el('question').textContent = done
    ? t('Your results', '本轮结果')
    : ref
      ? t('Which is the reference?', '哪张是参考图？')
      : t('Which looks more natural?', '哪张更自然？');
  el('round').textContent = Math.min(round + 1, deck.length) + ' / ' + deck.length;
  el('choices').replaceChildren();
  el('answer').textContent = '';
  el('score').replaceChildren();
  el('next').hidden = !revealed;
  el('tie').hidden = done || revealed;
  if (done) {
    const count = (list, id) => list.filter((a) => a.choice === id).length;
    for (const task of ['all', ...Object.keys(tasks)]) {
      const list = answers.filter((a) => task === 'all' || a.item.task === task);
      const p = document.createElement('p');
      p.textContent =
        (task === 'all' ? t('Total', '合计') : taskName(list[0].item)) +
        ' · ' +
        (ref ? t('Correct ', '认出参考图 ') : t('Preferred AdaIR ', '偏好复原图 ')) +
        count(list, ref ? 'target' : 'restored') +
        ' / ' +
        list.length +
        t(' · Ties ', ' · 难以区分 ') +
        count(list, 'tie');
      el('score').append(p);
    }
    if (!ref)
      for (const key of ['psnr_db', 'ssim']) {
        const valid = answers.filter((a) => a.choice !== 'tie' && a.item['gain_' + key] !== 0);
        const agree = valid.filter((a) => a.item['gain_' + key] > 0 === (a.choice === 'restored'));
        el('score').append(
          key.split('_')[0].toUpperCase() +
            t(' agreement ', ' 一致 ') +
            agree.length +
            ' / ' +
            valid.length +
            '   ',
        );
      }
    return;
  }
  const { item, restored } = deck[round];
  const keys = [0, 1].map((i) => (i === restored ? 'restored' : el('mode').value));
  const choose = (choice) => {
    if (ticket !== trial || revealed) return;
    answers.push({ item, choice });
    blind();
  };
  el('tie').disabled = true;
  try {
    const images = await Promise.all(keys.map((k) => imageAt(asset(item, k))));
    if (ticket !== trial) return;
    images.forEach((im, i) => {
      const btn = document.createElement('button'),
        key = keys[i];
      im.alt = '';
      im.draggable = false;
      btn.append(im, i ? 'B' : 'A');
      if (revealed) {
        const label = key === 'target' ? names()[2] : key === 'input' ? names()[0] : 'AdaIR';
        btn.append(' · ' + label + (answers[round].choice === key ? ' ✓' : ''));
      }
      btn.disabled = revealed;
      btn.onclick = () => choose(key);
      el('choices').append(btn);
    });
    el('tie').disabled = false;
    el('tie').onclick = () => choose('tie');
    if (revealed) {
      const metric = (k) => item[k + '_psnr_db'].toFixed(2) + ' dB / ' + item[k + '_ssim'].toFixed(4);
      el('answer').textContent =
        taskName(item) +
        ' · ' +
        item.id +
        ' · PSNR / SSIM · ' +
        names()[0] +
        ' ' +
        metric('input') +
        ' → AdaIR ' +
        metric('restored');
    }
  } catch {
    if (ticket === trial) errorMessage();
  }
}
el('mode').onchange = el('restart').onclick = restart;
el('next').onclick = () => {
  round++;
  blind();
};

// Local files never leave this page. Use the same FFT as the main viewer.
let source,
  analysis,
  generation = 0,
  fileId = 0;
const noise = Float32Array.from({ length: NN }, () => Math.random() * 2 - 1);
async function readPhoto(file) {
  if (!file) return;
  const id = ++fileId;
  el('message').textContent = '';
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024)
      throw Error();
    const bitmap = await createImageBitmap(file);
    try {
      if (id !== fileId) return;
      const side = Math.min(bitmap.width, bitmap.height);
      source = canvas(N, N);
      source
        .getContext('2d')
        .drawImage(
          bitmap,
          (bitmap.width - side) / 2,
          (bitmap.height - side) / 2,
          side,
          side,
          0,
          0,
          N,
          N,
        );
    } finally {
      bitmap.close();
    }
    processPhoto();
  } catch {
    if (id === fileId)
      el('message').textContent = t(
        'Choose a valid PNG, JPEG or WebP up to 20 MB.',
        '请选择不超过 20 MB 的有效 PNG、JPEG 或 WebP 图片。',
      );
  }
}
el('file').onchange = (e) => readPhoto(e.target.files[0]);
el('drop').ondragover = (e) => e.preventDefault();
el('drop').ondrop = (e) => {
  e.preventDefault();
  readPhoto(e.dataTransfer.files[0]);
};
function plane(c) {
  const pixels = c.getContext('2d').getImageData(0, 0, N, N).data;
  const ch = 'RGB'.indexOf(el('channel').value);
  return Float64Array.from({ length: NN }, (_, i) => {
    const k = i * 4;
    return ch < 0 ? 0.299 * pixels[k] + 0.587 * pixels[k + 1] + 0.114 * pixels[k + 2] : pixels[k + ch];
  });
}
async function processPhoto() {
  const effect = el('effect').value,
    strength = Number(el('strength').value);
  el('strength').disabled = effect === 'none';
  el('save').disabled = !source;
  if (!source) {
    renderFFT();
    return;
  }
  const id = ++generation;
  const work = canvas(N, N),
    context = work.getContext('2d');
  if (effect === 'blur') context.filter = 'blur(' + strength / 15 + 'px)';
  const input =
    effect === 'jpeg' && strength
      ? await imageAt(source.toDataURL('image/jpeg', 1 - strength * 0.0099))
      : source;
  if (id !== generation) return;
  context.drawImage(input, 0, 0);
  const original = plane(source),
    changed = plane(work);
  if (effect === 'noise')
    for (let i = 0; i < NN; i++)
      changed[i] = Math.max(0, Math.min(255, changed[i] + strength * noise[i]));
  analysis = { original, changed, first: transform(original), second: transform(changed) };
  renderFFT();
}
function renderFFT() {
  const r = Number(el('radius').value);
  el('bins').textContent = r;
  if (!analysis) return;
  const { original, changed, first, second } = analysis;
  const a = decompose(first, r, r),
    b = decompose(second, r, r);
  const scale =
    255 /
    Math.max(
      1,
      a.mag.reduce((m, v) => Math.max(m, v), 0),
      b.mag.reduce((m, v) => Math.max(m, v), 0),
    );
  el('plots').replaceChildren();
  function plot(name, values, factor = 1, offset = 0) {
    const c = figure(el('plots'), name);
    c.width = c.height = N;
    const context = c.getContext('2d'),
      data = context.createImageData(N, N);
    for (let i = 0; i < NN; i++) {
      data.data.fill(values[i] * factor + offset, 4 * i, 4 * i + 3);
      data.data[4 * i + 3] = 255;
    }
    context.putImageData(data, 0, 0);
  }
  plot(t('Original', '原图'), original);
  plot(t('Modified', '处理后'), changed);
  plot(t('Low pass', '低通'), b.low);
  plot(t('Original FFT', '原始频谱'), a.mag, scale);
  plot(t('Modified FFT', '处理后频谱'), b.mag, scale);
  plot(t('High pass · 3×', '高通 · 3 倍'), b.high, 3, 128);
  el('energy').textContent =
    t('Low-band energy (including DC) ', '低频能量占比（含直流） ') +
    (Number.isFinite(b.share) ? (100 * b.share).toFixed(2) + '%' : '—');
}
for (const key of ['channel', 'effect', 'strength']) el(key).oninput = processPhoto;
el('radius').oninput = renderFFT;
el('save').onclick = () => {
  const out = canvas(3 * N, 2 * (N + 36)),
    context = out.getContext('2d');
  context.fillStyle = '#071220';
  context.fillRect(0, 0, out.width, out.height);
  context.fillStyle = 'white';
  context.font = '16px sans-serif';
  el('plots')
    .querySelectorAll('canvas')
    .forEach((c, i) => {
      const x = (i % 3) * N,
        y = Math.floor(i / 3) * (N + 36);
      context.drawImage(c, x, y);
      context.fillText(c.nextSibling.textContent, x + 12, y + N + 24);
    });
  const link = document.createElement('a');
  link.href = out.toDataURL();
  link.download = 'frequency.png';
  link.click();
};

// A guided comparison every minute, with manual chapter navigation.
let chapter = 0,
  timer;
function slides() {
  return el('route').value === '3' ? [0, 10, 20] : [0, 5, 10, 15, 20];
}
function present() {
  const order = slides();
  chapter = Math.min(chapter, order.length - 1);
  el('jump').replaceChildren(...order.map((idx, i) => new Option(taskName(SAMPLES[idx]), i)));
  el('jump').value = chapter;
  const s = SAMPLES[order[chapter]];
  el('heading').textContent = taskName(s) + ' · ' + s.id;
  el('page').textContent = chapter + 1 + ' / ' + order.length;
  el('before').src = asset(s, 'input');
  el('after').src = asset(s, 'restored');
  const prompts = {
    enhance: t('Look at shadow detail and color.', '观察暗部细节与色彩。'),
    denoise_25: t('Compare fine textures with smooth surfaces.', '对比细密纹理与平坦表面。'),
    derain: t('Can you distinguish rain from narrow lines?', '看看去雨后细线是否保留。'),
    dehaze: t('Check distant contrast and the sky.', '观察远景对比度和天空。'),
    deblur: t('Inspect the contours of moving objects.', '观察运动物体的轮廓。'),
  };
  el('note').textContent =
    prompts[s.task] +
    t(' Input → AdaIR · PSNR ', ' 输入 → AdaIR · PSNR ') +
    s.input_psnr_db.toFixed(2) +
    ' → ' +
    s.restored_psnr_db.toFixed(2) +
    ' dB';
  el('play').textContent = timer ? t('Pause', '暂停') : t('Play', '自动播放');
}
function stop() {
  clearInterval(timer);
  timer = null;
}
function move(step) {
  stop();
  chapter = (chapter + step + slides().length) % slides().length;
  present();
}
el('back').onclick = () => move(-1);
el('forward').onclick = () => move(1);
el('jump').onchange = (e) => {
  chapter = Number(e.target.value);
  move(0);
};
el('route').onchange = () => {
  chapter = 0;
  move(0);
};
el('play').onclick = () => {
  if (timer) stop();
  else
    timer = setInterval(() => {
      if (chapter === slides().length - 1) stop();
      else chapter++;
      present();
    }, 60000);
  present();
};
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    el('message').textContent = t('Full screen unavailable', '当前环境不支持全屏');
  }
};
document.onkeydown = (e) => {
  if (view === 'talk' && e.target.tagName !== 'SELECT' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    move(e.key === 'ArrowRight' ? 1 : -1);
  }
};
const controls = {
  map: ['opacity'],
  blind: ['mode'],
  fft: ['channel', 'effect', 'strength', 'radius'],
  talk: ['route'],
};
for (const key of Object.values(controls).flat()) {
  const node = el(key),
    value = params.get(key);
  if (
    value !== null &&
    (node.type === 'range' || Array.from(node.options).some((o) => o.value === value))
  )
    node.value = value;
}
chapter = Math.max(0, Math.min(slides().length - 1, parseInt(params.get('chapter'), 10) || 0));
let view = Object.hasOwn(controls, params.get('view')) ? params.get('view') : 'map';
function show() {
  translate();
  el('message').textContent = '';
  for (const button of document.querySelectorAll('[data-view]')) {
    const active = button.dataset.view === view;
    button.setAttribute('aria-current', String(active));
    el(button.dataset.view).hidden = !active;
  }
  if (view === 'map') openMap();
  if (view === 'blind') deck.length ? blind() : restart();
  if (view === 'fft') processPhoto();
  if (view === 'talk') present();
}
for (const button of document.querySelectorAll('[data-view]'))
  button.onclick = () => {
    stop();
    request++;
    trial++;
    view = button.dataset.view;
    show();
  };
el('lang').onclick = () => {
  zh = !zh;
  try {
    localStorage.setItem('adair-lang', t('en', 'zh'));
  } catch {}
  show();
};
el('share').onclick = async () => {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  const q = url.searchParams;
  q.set('view', view);
  q.set('lang', t('en', 'zh'));
  for (const key of controls[view]) q.set(key, el(key).value);
  if (view === 'map') {
    q.set('sample', SAMPLES[selected].id);
    if (current && box) q.set('box', [box.x, box.y, box.w, box.h].join(','));
  }
  if (view === 'talk') q.set('chapter', chapter);
  try {
    await navigator.clipboard.writeText(url.href);
    el('message').textContent = t('View link copied', '已复制视图链接');
  } catch {
    el('message').textContent = url.href;
  }
};
show();
