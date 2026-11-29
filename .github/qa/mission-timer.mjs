import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const output = process.env.TIMER_EVIDENCE || 'artifacts/timer-qa';
await mkdir(output, {recursive:true});
let server, url = process.env.TIMER_URL, hash = process.env.TIMER_SHA;
if (!url) {
  const html = await readFile(process.env.TIMER_GAME || 'artifacts/timer/index.html');
  hash = createHash('sha256').update(html).digest('hex');
  server = createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url = 'http://127.0.0.1:' + server.address().port + '/';
}
assert.match(hash,/^[a-f0-9]{64}$/);

const locales = {ru:['Начать миссию','Время вышло'],en:['Begin mission','Time is up'],zh:['开始任务','时间到']};
const results = [];
async function verify([engine,driver]) {
  const browser = await driver.launch();
  try {
    for (const [locale,[start,expired]] of Object.entries(locales)) {
      const page = await browser.newPage({viewport:{width:320,height:840},locale:'en-US',hasTouch:true});
      page.setDefaultTimeout(12000);
      const errors = [];
      const outside = [];
      page.on('pageerror',error=>errors.push(String(error)));
      await page.context().route(/^https?:\/\//,route=>{
        const target = route.request().url();
        if (target.startsWith(url)) return route.continue();
        outside.push(target);
        return route.abort();
      });
      try {
        await page.clock.install();
        const response = await page.goto(url,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200);
        assert.equal(response.url(),url);
        assert.equal(createHash('sha256').update(await response.body()).digest('hex'),hash);
        await page.locator('#game-language').selectOption(locale);
        const city = page.frameLocator('iframe[title="VAMOS Developer City"]');
        const clock = city.locator('#missionSeconds');
        const action = code=>city.locator('[data-action="'+code+'"]').click();
        const next = ()=>city.locator('#next').click();
        const begin = ()=>city.getByRole('button',{name:start,exact:true}).click();
        await city.locator('[data-action=deny]').waitFor();
        assert.equal(await clock.count(),0);
        await action('deny');
        assert.equal(await clock.count(),0);
        await next();
        assert.equal(await clock.textContent(),'01:00');
        await page.clock.fastForward(8000);
        assert.equal(await clock.textContent(),'01:00');
        assert.equal(await city.locator('[data-action=allow]').isVisible(),false);
        await begin();
        await page.clock.fastForward(10000);
        await action('allow');
        assert.match(await clock.textContent(),/^00:[45]\d$/);
        await page.reload({waitUntil:'domcontentloaded'});
        assert.match(await clock.textContent(),/^00:[45]\d$/);
        await page.clock.fastForward(52000);
        await city.getByText(expired,{exact:true}).waitFor();
        assert.equal(await clock.textContent(),'00:00');
        assert.equal(await city.locator('[data-action=deny]').isVisible(),false);
        assert.ok((await city.locator('.mission-strategy').textContent()).length>5);
        await city.locator('.mission-countdown').screenshot({path:join(output,engine+'-'+locale+'-expired.png')});
        await city.locator('#retryMission').click();
        assert.equal(await clock.textContent(),'01:00');
        assert.match(await city.locator('.seat-meter strong').textContent(),/2 \/ \$3/);
        await begin();
        await action('allow');
        await action('deny');
        await next();
        for (const [duration,moves] of [
          ['00:45',['allow','freeze','deny']],['00:45',['allow','hold']],
          ['00:45',['local']],['00:30',['allow','b']],
        ]) {
          assert.equal(await clock.textContent(),duration);
          await begin();
          for (const move of moves) await action(move);
          await next();
        }
        await city.locator('#arena').waitFor();
        assert.equal(await clock.count(),0);
        assert.equal(await city.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth),false);
        const saves = await page.evaluate(()=>({
          timer:localStorage.getItem('vamos.preview.mission-timer.island-path.v1'),
          control:localStorage.getItem('vamos.preview.activation-living-money.island-path.v1'),
        }));
        assert.ok(saves.timer);
        assert.equal(saves.control,null);
        assert.deepEqual(errors,[]);
        assert.deepEqual(outside,[]);
        results.push({engine,locale,url,status:'PASS'});
      } catch (error) {
        results.push({engine,locale,url,status:'FAIL',error:String(error),errors,outside});
      } finally {
        console.log(JSON.stringify(results.at(-1)));
        await page.close();
      }
    }
  } finally { await browser.close(); }
}

try {
  const completed = await Promise.allSettled(Object.entries({chromium,firefox,webkit}).map(verify));
  for (const result of completed) if (result.status==='rejected') throw result.reason;
} finally {
  server?.close();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
}
assert.equal(results.length,9);
assert.ok(results.every(result=>result.status==='PASS'));
