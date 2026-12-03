import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const dir='artifacts/project';await mkdir(dir,{recursive:true});
let shell=await readFile(dir+'/timer.html','utf8');
let project=await readFile('my-project/index.html','utf8');
const pattern=/const pages=([^\n]+);\nconst frames/;
const m=shell.match(pattern);assert.ok(m);
const pages=JSON.parse(m[1]);pages.project=project.replace('vamos.my-project.validation.v1','vamos.preview.audio-001.validation.v1');
function rep(a,b){assert.equal(shell.split(a).length,2,a);shell=shell.replace(a,()=>b)}
rep('</nav></details>','<button data-page="project" aria-selected="false">My Project</button></nav></details>');
rep("arena:'Decision Arena', language:","arena:'Decision Arena', project:'My Project', language:");
rep("arena:'Арена решений', language:","arena:'Арена решений', project:'Мой проект', language:");
rep("arena:'决策竞技场', language:","arena:'决策竞技场', project:'我的项目', language:");
rep("arena:'VAMOS Decision Arena',city:","arena:'VAMOS Decision Arena',project:'VAMOS My Project',city:");
rep("for (const [id,f] of Object.entries(frames)) f.hidden = id!==page;","for (const [id,f] of Object.entries(frames)) { f.hidden = id!==page; if(id==='project') f.contentWindow.postMessage({kind:f.hidden?'vamos-project-hidden':'vamos-project-shown'},'*'); }");
shell=shell.replace(pattern,()=> 'const pages='+JSON.stringify(pages).replaceAll('<','\\u003c')+';\nconst frames');
shell=shell.replaceAll('vamos.preview.mission-timer.','vamos.preview.audio-001.');
// Keep the timer suite's existing keys separate; test the original timer build as well.
await writeFile(dir+'/index.html',shell);
