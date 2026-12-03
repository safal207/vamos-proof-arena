import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
const out='artifacts/audio-001';await mkdir(out,{recursive:true});
const html=await readFile('artifacts/project/index.html');
const server=createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const results=[];
try{
 for(const [engine,driver] of Object.entries({chromium,firefox,webkit})){
  const browser=await driver.launch();try{for(const width of [320,390,820]){
   const context=await browser.newContext({viewport:{width,height:780},hasTouch:width<500});
   const page=await context.newPage(),errors=[],outside=[];
   page.on('pageerror',e=>errors.push(e.message));
   await context.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(url))return r.continue();outside.push(r.request().url());return r.abort()});
   try{
    await page.clock.install();await page.goto(url);
    await page.locator('#game-language').selectOption('ru');
    const district=async id=>{await page.locator('#districts summary').click();await page.locator('[data-page="'+id+'"]').click()};
    await district('project');
    const p=page.frameLocator('iframe[title="VAMOS My Project"]'), status=p.locator('#audioStatus');
    const check=async (key,value)=>{await p.locator('#audioStatus[data-'+key+'="'+value+'"]').waitFor({state:'attached',timeout:5000})};
    const click=id=>p.locator('#'+id).click(), select=i=>p.locator('[data-answer="'+i+'"]').click();
    const volume=async(id,key)=>{await p.locator('#'+id).focus();await p.locator('#'+id).press(key)};
    await check('context','uninitialized');await check('enabled','false');
    await p.locator('#audioPanel summary').click();await click('audioToggle');
    await check('context','running');await check('active','true');await check('mode','explore');
    await page.clock.runFor(400);assert.ok(Number(await status.getAttribute('data-beats'))>0);
    await p.locator('[data-knowledge]').click();await check('mode','study');
    const beforeCard=Number(await status.getAttribute('data-cue-count'));
    await click('nextCard');await check('cue','card');assert.equal(Number(await status.getAttribute('data-cue-count')),beforeCard+1);
    await volume('musicVolume','Home');assert.equal(await p.locator('#musicVolume').inputValue(),'0');
    await page.clock.runFor(300);const frozen=await status.getAttribute('data-beats');await page.clock.runFor(900);assert.equal(await status.getAttribute('data-beats'),frozen);
    await p.locator('[data-view="path"]').click();await p.locator('[data-route-stage="0"]').click();await select(1);await check('cue','wrong');await check('mode','recovery');assert.equal(await p.locator('#xp').getAttribute('data-value'),'0');
    await volume('effectsVolume','Home');const silent=await status.getAttribute('data-cue-count');await select(1);assert.equal(await status.getAttribute('data-cue-count'),silent);
    await volume('effectsVolume','End');await volume('musicVolume','End');
    await select(0);await check('cue','correct');await check('mode','victory');await click('next');await select(0);await click('next');await click('start');await check('mode','mission');
    await page.clock.fastForward(76000);await check('mode','urgent');
    await district('city');await check('active','false');await check('mode','hidden');
    const silentBeats=await status.getAttribute('data-beats');await page.clock.fastForward(30000);assert.equal(await status.getAttribute('data-beats'),silentBeats);
    await district('project');await check('active','true');await check('mode','study');assert.equal(await p.locator('#clock').getAttribute('data-mode'),'paused');
    await click('start');await page.clock.fastForward(16000);await check('cue','expired');await check('mode','recovery');assert.equal(await p.locator('#xp').getAttribute('data-value'),'200');
    await click('start');await select(0);await check('cue','correct');assert.equal(await p.locator('#xp').getAttribute('data-value'),'300');
    await click('audioToggle');await check('enabled','false');await check('mode','off');const muted=await status.getAttribute('data-cue-count');
    await p.locator('[data-view="knowledge"]').click();await click('nextCard');assert.equal(await status.getAttribute('data-cue-count'),muted);
    await page.reload();await district('project');await check('context','uninitialized');await check('enabled','false');assert.equal(await p.locator('#musicVolume').inputValue(),'100');assert.equal(await p.locator('#effectsVolume').inputValue(),'100');
    for(const lang of ['en','zh','ru']){await page.locator('#game-language').selectOption(lang);await p.locator('html[lang="'+lang+'"]').waitFor();await p.locator('#audioPanel summary').click();assert.equal(await p.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth),false);await p.locator('#audioPanel summary').click()}
    await p.locator('#audioPanel summary').click();await page.screenshot({path:out+'/'+engine+'-'+width+'.png'});
    // Simulate an audio backend that never resolves resume, without weakening the real-context checks above.
    await p.locator('html').evaluate(el=>{const w=el.ownerDocument.defaultView;const proto=(w.AudioContext||w.webkitAudioContext).prototype;w.__originalResume=proto.resume;proto.resume=function(){return new Promise(()=>{})}});
    await click('audioToggle');await check('mode','loading');await page.clock.fastForward(4000);await check('mode','unavailable');await check('enabled','false');assert.equal(await p.locator('#audioToggle').isEnabled(),true);
    await p.locator('html').evaluate(el=>{const w=el.ownerDocument.defaultView;(w.AudioContext||w.webkitAudioContext).prototype.resume=w.__originalResume;delete w.__originalResume});
    assert.equal(await p.locator('#xp').getAttribute('data-value'),'300');await click('audioToggle');await check('context','running');await check('enabled','true');await click('audioToggle');await check('enabled','false');
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);results.push({engine,width,status:'PASS'});
   }catch(e){results.push({engine,width,status:'FAIL',error:String(e),errors,outside})}finally{console.log(JSON.stringify(results.at(-1)));await context.close()}
  }}finally{await browser.close()}
 }
}finally{server.close();await writeFile(out+'/results.json',JSON.stringify(results,null,2))}
assert.equal(results.length,9);assert.ok(results.every(x=>x.status==='PASS'));
