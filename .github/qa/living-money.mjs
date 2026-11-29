import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
const url=process.env.GAME_URL || 'https://safal207.github.io/vamos-proof-arena/';
const expected=process.env.GAME_SHA;
const out='artifacts/islands';
await mkdir(out,{recursive:true});
const results=[];
for(const [engine,driver] of Object.entries(process.env.LOCAL_CHROME?{chromium}:{chromium,firefox,webkit})){
 const browser=await driver.launch(process.env.LOCAL_CHROME?{executablePath:process.env.LOCAL_CHROME,args:['--no-sandbox']}: {});
 try{
 for(const width of (process.env.LOCAL_CHROME?[320]:[320,390,820])){
  const ctx=await browser.newContext({locale:'ru-RU',viewport:{width,height:740},hasTouch:true});
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const city=page.frameLocator('iframe[title="VAMOS Developer City"]');
  const see=(selector)=>city.locator(selector).waitFor({state:'visible',timeout:5000});
  const choose=(code)=>city.locator('[data-action="'+code+'"]').click();
  const districts=async id=>{await page.locator('#districts summary').click();await page.locator('[data-page="'+id+'"]').click()};
  try{
    const response=await page.goto(url);
    assert.equal(response.status(),200);
    assert.equal(createHash('sha256').update(await response.body()).digest('hex'),expected);
    await see('.island-question');
    const money=()=>city.locator('.lm-panel');const cents=(k)=>money().locator('[data-kind="'+k+'"]').getAttribute('data-cents');
    assert.equal(await cents('available'),'300');assert.equal(await cents('request'),'1000');assert.ok(await money().locator('svg').count()>=2);await page.screenshot({path:out+'/'+engine+'-'+width+'-money-first.png'});
    assert.match(await city.locator('h1').textContent(),/Хватит на билет/);
    assert.equal(await city.locator('[data-action]').count(),2);
    assert.equal(await page.locator('[data-page="bank"]').isVisible(),false);
    assert.equal(await city.locator('#musicToggle').isVisible(),false);
    for(const code of ['bypass','bypass'])await choose(code);
    assert.match(await city.locator('#feedback').textContent(),/Останови покупку/);assert.equal(await cents('available'),'300');assert.equal(await money().getAttribute('data-motion'),'blocked');
    const picker=page.locator('#game-language');
    assert.deepEqual(await picker.locator('option').allTextContents(),['Русский','English','简体中文']);
    for (const [lang,heading,hint,menu] of [
      ['en','Can we afford the ticket?','Keep the $3 for the next island.','Districts'],
      ['zh','够买车票吗？','拦下购买，伙伴就能保住 3 美元。','游戏区域'],
      ['ru','Хватит на билет?','Останови покупку, и все $3 останутся у спутника.','Районы игры']
    ]) {
      await picker.selectOption(lang);
      await city.getByRole('heading',{name:heading,exact:true}).waitFor();
      assert.equal(await city.locator('#feedback').textContent(),hint);
      assert.equal(await page.locator('#districts summary').textContent(),menu);assert.equal(await money().locator('[data-kind="available"] .lm-label').textContent(),{ru:'Доступно',en:'Available',zh:'可用'}[lang]);
    }
    await choose('deny'); await see('#next');assert.equal(await cents('protect'),'300');assert.equal(await money().getAttribute('data-motion'),'protect');
    assert.match(await city.locator('.island-label').textContent(),/100 XP/);
    await city.locator('#next').click();
    assert.match(await city.locator('.seat-meter strong').textContent(),/2 \/ \$3/);assert.equal(await cents('reserve'),'200');assert.equal(await cents('available'),'100');
    await choose('allow'); await page.reload(); await see('.seat-meter');
    assert.match(await city.locator('.seat-meter strong').textContent(),/3 \/ \$3/);assert.equal(await cents('reserve'),'300');assert.equal(await cents('available'),'0');
    await choose('allow'); await choose('deny'); await see('#next');
    for(const [name,sequence] of [['storm',['allow','freeze','deny']],['signal',['allow','hold']],['gate',['local']],['receipt',['allow','b']]]){
      await city.locator('#next').click();
      await city.locator('.clue summary').click();
      assert.ok((await city.locator('.clue p').textContent()).length>10);
      assert.ok(await money().locator('svg').count()>=2);for(const code of sequence){await choose(code);assert.ok(await money().isVisible());}if(name==='storm')assert.equal(await cents('reserve'),'100');if(name==='signal')assert.equal(await cents('reserve'),'200');if(name==='gate')assert.equal(await cents('settled'),'0');if(name==='receipt'){assert.equal(await cents('settled'),'80');assert.equal(await cents('reserve'),'0');assert.equal(await cents('release'),'20');}
      await see('#next');
    }
    await city.locator('#next').click();
    await see('#arena');
    await page.reload();await see('#arena');
    await city.locator('.adventure-menu summary').click();
    await city.locator('#walletNav').click();
    assert.match(await city.locator('#view').textContent(),/600/);
    assert.match(await city.locator('.hud').textContent(),/9/);
    if(!await city.locator('#cityNav').isVisible()) await city.locator('.adventure-menu summary').click();
    await city.locator('#cityNav').click();
    await city.locator('#livingEconomy').click();
    const econ=page.frameLocator('iframe[title="Living Economy"]');
    await econ.locator('[data-task="audit"]').click();const cashBefore=await econ.locator('[data-field="cash"]').allTextContents();await econ.locator('#unsafe').click();assert.deepEqual(await econ.locator('[data-field="cash"]').allTextContents(),cashBefore);assert.equal(await econ.locator('#lm-economy .lm-panel').getAttribute('data-motion'),'blocked');await econ.locator('#approve').click();assert.equal(await econ.locator('#lm-economy .lm-panel').getAttribute('data-motion'),'settled');const changes=await econ.locator('#lm-economy .lm-amount').allTextContents();assert.equal(changes.length,2);assert.equal(changes[0].slice(1),changes[1].slice(1));assert.equal(await econ.locator('.lm-business-art svg').count(),4);await page.screenshot({path:out+'/'+engine+'-'+width+'-money-economy.png'});
    assert.equal(await econ.locator('#xp').textContent(),'25');
    await districts('bank');
    const bank=page.frameLocator('iframe[title="Valta Bank"]');
    await bank.locator('[data-station="vault"]').click();const bankBefore=await bank.locator('#lm-bank [data-cents]').evaluateAll(nodes=>nodes.map(n=>n.dataset.cents));await bank.locator('[data-answer="2"]').click();assert.deepEqual(await bank.locator('#lm-bank [data-cents]').evaluateAll(nodes=>nodes.map(n=>n.dataset.cents)),bankBefore);await bank.locator('[data-answer="1"]').click();assert.ok(await bank.locator('#lm-bank svg').count()>=2);await page.screenshot({path:out+'/'+engine+'-'+width+'-money-bank.png'});
    assert.equal(await bank.locator('#xp').textContent(),'25');await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await bank.locator('#lm-bank svg').first().evaluate(n=>getComputedStyle(n).animationName),'none');
    for(const [lang,title,economyTitle] of [
      ['en','Valta Bank','City economy'],['ru','Банк Valta','Экономика города'],['zh','Valta 银行','城市经济']
    ]){
      await picker.selectOption(lang);
      await bank.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.equal(await bank.locator('#xp').textContent(),'25');
      await districts('economy');
      await econ.getByRole('heading',{name:economyTitle,exact:true}).waitFor();
      assert.equal(await econ.locator('#xp').textContent(),'25');
      await districts('bank');
    }
    await page.reload();
    assert.equal(await picker.inputValue(),'zh');
    await districts('bank');
    await bank.getByRole('heading',{name:'Valta 银行',exact:true}).waitFor();
    assert.equal(await bank.locator('#xp').textContent(),'25');
    await districts('economy');
    await econ.getByRole('heading',{name:'城市经济',exact:true}).waitFor();
    assert.equal(await econ.locator('#xp').textContent(),'25');
    await picker.selectOption('ru');
    await districts('city');
    if(!await city.locator('#reset').isVisible())await city.locator('.adventure-menu summary').click();
    await city.locator('#reset').click();await see('.island-scene');await page.reload();await see('.island-scene');
    assert.equal(await city.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    if(width===390||process.env.LOCAL_CHROME)await page.screenshot({path:out+'/'+engine+'-'+width+'.png'});
    assert.deepEqual(errors,[]);
    results.push({engine,width,status:'PASS',url});
  }catch(e){results.push({engine,width,status:'FAIL',error:String(e),errors});}finally{console.log(JSON.stringify(results.at(-1)));await ctx.close()}
 }
 }finally{await browser.close()}
}
await writeFile(out+'/results.json',JSON.stringify(results,null,2));
assert.ok(results.every(r=>r.status==='PASS'));
