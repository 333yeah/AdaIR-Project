// Run against a static HTTP server, from the project root.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.SITE || 'http://127.0.0.1:8100/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(60000);
    await p.addInitScript(() => localStorage.setItem('adair-lang', 'zh'));
    const english = async () => assert.equal(await p.getAttribute('html', 'lang'), 'en');
    await p.goto(base + '?lang=zh');
    await english();
    await p.click('#language');
    assert.match(await p.innerText('#results h3'), /1,794 对/);
    assert.match(await p.innerText('#gainSummary'), /1,794 .*1,769 .*25 /);
    const coverage = p.locator('#replica .coverage');
    const counts = [15, 68, 100, 500, 1111];
    assert.deepEqual(await coverage.allTextContents(), counts.map(n => '全量 · ' + n + '/' + n));
    await p.locator('#compareMode button').last().click();
    assert.match(await p.innerText('#compareNote'), /保留三位小数/);
    await p.locator('#tableMode button').last().click();
    assert.match(await p.innerText('#bench'), /峰值显存/);
    assert.match(await p.innerText('#bench'), /去模糊 ↗/);
    await p.click('#language');
    await english();
    assert.deepEqual(await coverage.allTextContents(), counts.map(n => 'Full · ' + n + '/' + n));
    assert.match(await p.innerText('#bench'), /Peak MiB/);
    await p.click('#language');
    await p.reload();
    await english();
    await p.click('#language');
    await p.click('#language');
    await english();
    assert.match(await p.innerText('#results h3'), /1,794 pairs/);
    await p.click('#language');
    assert.match(await p.innerText('#stepText'), /α = \d+\.\d+、β = \d+\.\d+/);
    await p.getByText('增益热力图', { exact: true }).click();
    await p.waitForURL('**/explore/index.html');
    await english();
    await p.click('#lang');
    const tab = (name) => p.click('[data-view="' + name + '"]');
    await p.waitForSelector('#crops canvas');
    assert.match(await p.innerText('#better'), /改善/);
    for (let i = 0; i < 25; i++) {
      await p.selectOption('#sample', String(i));
      await p.waitForFunction((i) => current?.item === SAMPLES[i], i);
      const result = await p.evaluate(() => {
        box = { x: 0, y: 0, w: current.w, h: current.h };
        draw();
        return [
          document.querySelector('#region').textContent,
          current.item.restored_psnr_db.toFixed(2),
          current.counts.reduce((a, b) => a + b),
          current.w * current.h,
        ];
      });
      assert(result[0].endsWith(result[1] + ' dB'), result.join(' '));
      assert.equal(result[2], result[3]);
    }
    await p.click('#worst');
    const rect = await p.locator('#heat').boundingBox();
    await p.mouse.move(rect.x + 20, rect.y + 30);
    await p.mouse.down();
    await p.mouse.move(rect.x + 100, rect.y + 110);
    await p.mouse.up();
    await p.waitForFunction(() => !start);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: null }));
    await p.click('#share');
    const url = await p.innerText('#message');
    const read = () => p.evaluate(() => [selected, box]);
    const expected = await read();
    assert.equal(new URL(url).searchParams.has('lang'), false);
    await p.goto(url);
    await english();
    await p.click('#lang');
    await p.waitForSelector('#crops canvas');
    assert.deepEqual(await read(), expected);
    await tab('blind');
    for (const mode of ['input', 'target']) {
      await p.selectOption('#mode', mode);
      for (let i = 0; i < 10; i++) {
        await p.waitForSelector('#choices button:enabled');
        assert.equal(await p.innerText('#answer'), '');
        await p.click(i % 2 ? '#tie' : '#choices button:first-child');
        await p.waitForSelector('#choices.answered button');
        assert.equal(await p.locator('#choices .picked').count(), i % 2 ? 0 : 1);
        if (i === 0) {
          const pic = p.locator('#choices img').first();
          assert.equal(await pic.evaluate((im) => getComputedStyle(im).cursor), 'zoom-in');
          await pic.click();
          await p.locator('#choices .blindFrame').first().hover({ position: { x: 35, y: 42 } });
          const origins = await p.locator('#choices img').evaluateAll((imgs) => imgs.map(im => im.style.transformOrigin));
          assert.equal(origins[0], origins[1]);
          assert.equal(await p.locator('#choices.zoomed img').count(), 2);
          await p.click('#choices button:last-child');
          assert.equal(await p.locator('#choices.zoomed').count(), 0);
          assert.equal(await p.evaluate(() => answers.length), 1);
        }
        assert.match(await p.innerText('#answer'), /SSIM/);
        await p.click('#next');
      }
      assert.equal(await p.locator('#score p').count(), 6);
      assert.equal(await p.locator('#reviewPicks button').count(), 10);
    }
    await tab('fft');
    await p.setInputFiles('#file', 'assets/enhance/669/input.png');
    await p.waitForSelector('#plots canvas');
    for (const effect of ['jpeg', 'blur', 'noise', 'none']) {
      await p.selectOption('#effect', effect);
      await p.selectOption('#channel', 'R');
      await p.locator('#radius').fill('128');
      await p.waitForFunction(() => document.querySelector('#energy').textContent.includes('100.00%'));
    }
    const download = p.waitForEvent('download');
    await p.click('#save');
    assert.equal((await download).suggestedFilename(), 'frequency.png');
    await tab('talk');
    await p.selectOption('#route', '5');
    await p.locator('#heading').click();
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.innerText('#page'), '2 / 5');
    await p.click('#lang');
    assert.equal(await p.innerText('#lang'), '中文');
    for (const view of ['blind', 'fft', 'talk']) {
      await tab(view);
      await p.click('#lang');
      await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: null, configurable: true }));
      await p.click('#share');
      const shared = new URL(await p.innerText('#message'));
      assert.equal(shared.searchParams.get('view'), view);
      assert.equal(shared.searchParams.has('lang'), false);
      await p.goto(shared.href);
      await english();
      assert(await p.isVisible('#' + view));
    }
    for (const width of [320, 390, 1280]) {
      await p.setViewportSize({ width, height: 800 });
      for (const view of ['talk', 'blind', 'fft', 'map']) {
        await tab(view);
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          view + ' ' + width,
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log('Studio checks passed');
  } finally {
    await browser.close();
  }
})();
