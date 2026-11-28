import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';
import { check, replay } from '../living-economy-engine.mjs';

const root = 'https://safal207.github.io/vamos-proof-arena/';
const release = '6aeb7303766d40cf3c301b332d44a61622e3a877019c63c627023b3b914db657';
const stable = '5e80ddc53f505a40fc953dd0cf6fbe8bb5fc9cd66af76519b91f4a1d4503f7d1';
const out = 'artifacts/public-launch';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
await mkdir(out, { recursive: true });
const roots = [];
const results = [];
for (const [path, expected] of [['', release], ['playtest/', release], ['VAMOS-PLAYTEST.html', release], ['stable/', stable]]) {
  const response = await fetch(root + path);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, path);
  assert.equal(digest(bytes), expected, path);
  roots.push({ url: response.url, status: response.status, bytes: bytes.length, sha256: expected });
}
await writeFile(out + '/http.json', JSON.stringify(roots, null, 2));

for (const [engine, driver] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await driver.launch();
  try {
    for (const width of [320, 390, 820]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: width < 500 }) });
      const page = await context.newPage();
      const errors = [], requests = [];
      page.on('pageerror', e => errors.push(e.message));
      context.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
      const city = page.frameLocator('iframe[title="VAMOS Developer City"]');
      const bank = page.frameLocator('iframe[title="Valta Bank"]');
      const economy = page.frameLocator('iframe[title="Living Economy"]');
      const tab = name => page.locator('[data-page="' + name + '"]').click();
      const click = (frame, s) => frame.locator(s).click();
      const value = (frame, s) => frame.locator(s).textContent();
      const fits = async frame => assert.equal(await frame.locator('html').evaluate(el => el.scrollWidth <= el.ownerDocument.defaultView.innerWidth), true);
      const photo = async (name, frame) => {
        if (width !== 390) return;
        await frame.locator('html').evaluate(el => el.ownerDocument.defaultView.scrollTo(0, 0));
        await page.screenshot({path: out + '/' + engine + '-' + width + '-' + name + '.png'});
      };
      try {
        const response = await page.goto(root);
        assert.equal(response.status(), 200);
        assert.equal(digest(await response.body()), release);
        await click(city, '#musicToggle');
        assert.equal(await city.locator('#musicToggle').getAttribute('aria-pressed'), 'true');
        await click(city, '#musicToggle');
        await click(city, '#cityNav');
        await fits(page); await fits(city); await photo('city', city);
        await click(city, '#livingEconomy');
        await click(economy, '[data-task="audit"]');
        await click(economy, '#unsafe');
        assert.equal(await value(economy, '#xp'), '0');
        for (const task of ['audit', 'training', 'catering', 'protection']) {
          await click(economy, '[data-task="' + task + '"]');
          await click(economy, '#approve');
          await click(economy, '#approve');
        }
        assert.equal(await value(economy, '#xp'), '125');
        assert.equal(await value(economy, '#daily'), '4/4');
        assert.equal(await value(economy, '#turnover'), '44.00 VC');
        const ledger = await economy.locator('html').evaluate(() => JSON.parse(localStorage.getItem('vamos.living-economy.v1')).events);
        assert.equal(ledger.length, 4);
        assert.equal(check(replay(ledger)), true);
        await fits(economy); await photo('economy', economy);
        await click(economy, '#back');
        await page.locator('[data-page="city"][aria-selected="true"]').waitFor();
        await click(city, '#valtaBank');
        const arts = new Set();
        for (const hero of ['fox','turtle','owl','bear']) {
          await bank.locator('#hero').selectOption(hero);
          arts.add(await bank.locator('#avatar svg').innerHTML());
        }
        assert.equal(arts.size, 4);
        await click(bank, '#soundToggle');
        assert.equal(await bank.locator('#soundToggle').getAttribute('aria-pressed'), 'true');
        await click(bank, '#soundToggle');
        await click(bank, '[data-station="vault"]');
        await click(bank, '[data-answer="2"]');
        assert.equal(await value(bank, '#xp'), '0');
        await click(bank, '[data-answer="1"]');
        assert.equal(await bank.locator('#avatar').getAttribute('data-mood'), 'good');
        await click(bank, '[data-answer="1"]');
        assert.equal(await value(bank, '#xp'), '25');
        assert.equal(await bank.locator('#avatar').getAttribute('data-mood'), 'done');
        await fits(bank); await photo('bank', bank);
        await page.emulateMedia({reducedMotion:'reduce'});
        assert.equal(await bank.locator('#avatar .face').evaluate(el => getComputedStyle(el).animationName), 'none');
        await page.reload();
        await tab('bank');
        assert.equal(await value(bank, '#xp'), '25');
        assert.equal(await bank.locator('#hero').inputValue(), 'bear');
        await tab('economy');
        assert.equal(await value(economy, '#xp'), '125');
        assert.equal(await value(economy, '#daily'), '4/4');
        assert.deepEqual(errors, []);
        assert.deepEqual([...new Set(requests)], [root]);
        results.push({ engine, version: browser.version(), width, url: root, status:'PASS', bankXP:25, economyXP:125, daily:'4/4', errors, requests });
      } catch (err) {
        await page.screenshot({path: out + '/' + engine + '-' + width + '-error.png'}).catch(()=>{});
        results.push({engine, width, status:'FAIL', error:String(err), errors, requests});
      } finally {
        await context.close();
        await writeFile(out + '/results.json', JSON.stringify(results, null, 2));
        console.log(JSON.stringify(results.at(-1)));
      }
    }
  } finally { await browser.close(); }
}
assert.equal(results.filter(r => r.status === 'PASS').length, 9);
