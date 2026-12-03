import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
const out='artifacts/vfx-001';await mkdir(out,{recursive:true});
const html=await readFile('artifacts/project/index.html');
const server=createServer((_,res)=>res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html));
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const results=[];
try{for(const [engine,driver] of Object.entries({chromium,firefox,webkit})){
 const browser=await driver.launch();try{for(const width of [320,390,820]){
 const ctx=await browser.newContext({viewport:{width,height:780},hasTouch:width<500});
 const page=await ctx.newPage(),errors=[],outside=[];
 page.on('pageerror',e=>errors.push(e.message));await ctx.route(/^https?:\/\//,r=>{if(r.request().url().startsWith(url))return r.continue();outside.push(r.request().url());return r.abort()});
 try{
 await page.clock.install();await page.goto(url);await page.locator('#game-language').selectOption('ru');
 const district=async id=>{await page.locator('#districts summary').click();await page.locator('[data-page="'+id+'"]').click()};
 await district('project');const p=page.frameLocator('iframe[title="VAMOS My Project"]'),stage=p.locator('#effectsStage');
 const xp=()=>p.locator('#xp').getAttribute('data-value'),choose=i=>p.locator('[data-answer="'+i+'"]').click(),click=id=>p.locator('#'+id).click();
 const fx=async kind=>{await p.locator('#challenge[data-fx="'+kind+'"]').waitFor({state:'attached'})};
 assert.equal(await stage.locator('.fx-particle').count(),0);
 await p.locator('[data-knowledge]').click();await click('nextCard');assert.equal(await p.locator('#knowledgeCard').getAttribute('data-fx'),'card');assert.equal(await xp(),'0');
 await page.clock.fastForward(1100);assert.equal(await p.locator('#knowledgeCard[data-fx]').count(),0);
 await p.locator('[data-view="path"]').click();await p.locator('[data-route-stage="0"]').click();
 await choose(1);await fx('wrong');assert.equal(await xp(),'0');assert.equal(await stage.locator('.fx-particle').count(),0);
 await choose(0);await fx('correct');assert.equal(await xp(),'100');assert.equal(await stage.locator('.fx-particle').count(),16);assert.equal(await stage.locator('.fx-reward').textContent(),'+100 XP · Proof');
 assert.equal(await stage.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
 await page.screenshot({path:out+'/'+engine+'-'+width+'-reward.png'});
 await page.clock.fastForward(1200);assert.equal(await stage.locator('.fx-particle,.fx-reward').count(),0);assert.equal(await p.locator('#xp[data-fx]').count(),0);
 await click('next');await page.emulateMedia({reducedMotion:'reduce'});await choose(0);await fx('correct');assert.equal(await xp(),'200');assert.equal(await stage.locator('.fx-particle,.fx-reward').count(),0);assert.equal(await p.locator('#xp').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});await click('next');await click('start');await fx('start');
 await page.clock.fastForward(76000);assert.equal(await p.locator('#challenge').getAttribute('data-urgent'),'true');assert.equal(await p.locator('#timerNotice').isVisible(),true);await page.screenshot({path:out+'/'+engine+'-'+width+'-urgent.png'});
 await click('pause');assert.equal(await p.locator('#challenge').getAttribute('data-urgent'),'false');await click('start');await page.clock.fastForward(16000);await fx('expired');assert.equal(await xp(),'200');
 await click('start');await choose(0);assert.equal(await xp(),'300');await fx('correct');await p.locator('[data-view="path"]').click();assert.equal(await stage.locator('.fx-particle,.fx-reward').count(),0);
 await p.locator('[data-route-stage="0"]').click();assert.equal(await p.locator('[data-answer]').count(),0);assert.equal(await xp(),'300');assert.equal(await stage.locator('.fx-particle').count(),0);
 await page.reload();await district('project');assert.equal(await xp(),'300');assert.equal(await stage.locator('.fx-particle,.fx-reward').count(),0);
 assert.equal(await p.locator('html').evaluate(e=>e.scrollWidth>e.clientWidth),false);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);results.push({engine,width,status:'PASS'});
 }catch(e){results.push({engine,width,status:'FAIL',error:String(e),errors,outside})}finally{console.log(JSON.stringify(results.at(-1)));await ctx.close()}
 }}finally{await browser.close()}
}}finally{server.close();await writeFile(out+'/results.json',JSON.stringify(results,null,2))}
assert.equal(results.length,9);assert.ok(results.every(x=>x.status==='PASS'));
