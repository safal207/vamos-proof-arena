import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const files = ['../index.html', '../playtest/index.html', '../VAMOS-PLAYTEST.html']
  .map(path => new URL(path, import.meta.url));
const [bundle, ...copies] = await Promise.all(files.map(file => readFile(file, 'utf8')));
assert.ok(copies.every(copy => copy === bundle), 'The standalone game copies must match');
const arena = await readFile(new URL('./index.html', import.meta.url), 'utf8');
const cards = await readFile(new URL('./cards.jpg', import.meta.url));
const onboardingCopy = arena.match(/<script type="application\/json" id="valta-onboarding-copy">([\s\S]*?)<\/script>/);
assert.ok(onboardingCopy, 'Missing shared Valta onboarding copy');
const onboarding = JSON.parse(onboardingCopy[1]);
assert.equal(new URL(onboarding.url).origin, 'https://valta.co');
const arenaPage = arena.replace('url("./cards.jpg")', 'url("data:image/jpeg;base64,' + cards.toString('base64') + '")');
assert.notEqual(arena, arenaPage, 'Missing card artwork reference');

const pagesPattern = /const pages=([^\n]+);\nconst frames/;
const embedded = bundle.match(pagesPattern);
assert.ok(embedded, 'Missing standalone game pages');
const pages = JSON.parse(embedded[1]);
pages.arena = arenaPage;

function insertOnce(source, before, addition) {
  if (source.includes(addition)) return source;
  assert.equal(source.split(before).length, 2, 'Expected one integration target: ' + before);
  return source.replace(before, () => addition + before);
}

const victoryButton = `translations['Enter Decision Arena'] = {ru:'На Арену решений',zh:'进入决策竞技场'};
const beforeDecisionArena = renderView;
renderView = function () {
  beforeDecisionArena();
  if (tab !== 'victory') return;
  $('arena').insertAdjacentHTML('beforebegin', btn('decisionArena', 'Enter Decision Arena', 'primary'));
  bind('decisionArena', () => parent.postMessage({
    kind:'vamos-playtest-nav', page:'decision-arena.html',
  }, '*'));
};
`;
const headerTheme = `<style id="vamos-header-theme">
body>header{
  --header-gold:#f2bf63;
  --header-cream:#fff1d1;
  --header-ink:#422a1b;
  background:radial-gradient(ellipse at 16% 0,#825033,transparent 60%),linear-gradient(180deg,#57331f,#392315);
  border-bottom:3px solid var(--header-gold);
  box-shadow:0 3px 0 #59392622,inset 0 1px #e2aa5854;
  color:var(--header-cream);
}
.topline h1{display:flex;align-items:center;gap:7px;color:#ffdf91;font-weight:950;letter-spacing:.2px;text-shadow:0 2px #392315}
.topline h1::before{content:"";width:9px;height:9px;flex:none;background:#54b9a6;border:1px solid #b0ebcc;border-radius:2px;transform:rotate(45deg)}
.topline span{color:#ffedc8}
#districts summary{color:var(--header-cream);border-radius:8px}
#districts summary::marker{color:var(--header-gold)}
#districts summary:focus-visible,#game-language:focus-visible{outline:2px solid #fff1d1;outline-offset:1px}
#districts nav{
  background:#fff2d3;
  border:2px solid #70482d;
  border-radius:0 0 12px 12px;
  box-shadow:0 4px 0 #59392638;
}
#districts button{background:#fff8e6;color:var(--header-ink);border-color:#a6784a;overflow-wrap:anywhere}
#districts button[aria-selected=true]{background:#ffd786;color:#392519;border-color:#835531}
#districts button:focus-visible{outline-color:#195749}
#game-language{
  background-color:#195749;
  color:#fff8e6;
  border-color:#e9c681;
}
@media(max-width:420px){
  .topline h1{font-size:15px;gap:5px}
  .topline h1::before{width:7px;height:7px}
  #districts summary{white-space:nowrap;padding-inline:5px;font-size:13px}
  #districts nav{grid-template-columns:repeat(2,minmax(0,1fr))}
}
</style>`;
const valtaHandoff = `// VAMOS Valta onboarding start
const islandValtaOnboarding = ${JSON.stringify(onboarding)};
for (const label of ['action', 'note', 'reward']) {
  translations[islandValtaOnboarding.en[label]] = {
    ru:islandValtaOnboarding.ru[label], zh:islandValtaOnboarding.zh[label],
  };
}
function collectIslandShield() {
  try {
    const key = islandValtaOnboarding.islandShieldKey;
    if (localStorage.getItem(key) !== '1') localStorage.setItem(key, '1');
    return true;
  } catch { return false; }
}
const beforeValtaHandoff = renderView;
renderView = function () {
  beforeValtaHandoff();
  if (s.m < 1) return;
  const rewardCollected = collectIslandShield();
  if (tab !== 'proof' || s.m !== 1) return;
  const panel = document.createElement('div');
  panel.id = 'valta-island-onboarding';
  panel.className = 'valta-island-onboarding';
  if (rewardCollected) {
    const reward = document.createElement('strong');
    reward.textContent = islandValtaOnboarding.en.reward;
    panel.append(reward);
  }
  const note = document.createElement('p');
  note.textContent = islandValtaOnboarding.en.note;
  const link = document.createElement('a');
  link.id = 'valta-island-link';
  link.className = 'cta primary';
  link.href = islandValtaOnboarding.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = islandValtaOnboarding.en.action;
  panel.append(note, link);
  const previous = $('realWorld');
  if (previous) previous.replaceWith(panel);
  else $('next').before(panel);
};
// VAMOS Valta onboarding end
`;
const islandOnboardingStyle = `<style id="valta-island-onboarding-theme">
.valta-island-onboarding{display:grid;gap:8px;padding:10px;background:#fff0ca;border:1px solid #a6784a;border-radius:12px}
.valta-island-onboarding .cta{display:grid;place-items:center;text-decoration:none;text-wrap:balance}
</style>`;
pages.city = insertOnce(pages.city, 'const drawBeforeSave=render;', victoryButton);
pages.city = pages.city.replace(/\/\/ VAMOS Valta onboarding start\n[\s\S]*?\/\/ VAMOS Valta onboarding end\n/, '');
pages.city = insertOnce(pages.city, 'const drawBeforeSave=render;', valtaHandoff);
pages.city = pages.city.replace(/<style id="valta-island-onboarding-theme">[\s\S]*?<\/style>/, '');
pages.city = insertOnce(pages.city, '</head>', islandOnboardingStyle);
let shell = bundle.replace(pagesPattern, () =>
  'const pages=' + JSON.stringify(pages).replaceAll('<', '\\u003c') + ';\nconst frames');
shell = insertOnce(shell, '</nav></details>', '<button data-page="arena" aria-selected="false">Арена решений</button>');
shell = insertOnce(shell, '#game-language{', 'nav{grid-template-columns:repeat(4,minmax(0,1fr))}');
shell = insertOnce(shell, "language:'Language'", "arena:'Decision Arena', ");
shell = insertOnce(shell, "language:'Язык'", "arena:'Арена решений', ");
shell = insertOnce(shell, "language:'语言'", "arena:'决策竞技场', ");
shell = insertOnce(shell, "city:'VAMOS Developer City',bank:", "arena:'VAMOS Decision Arena',");
shell = insertOnce(shell, "'vamos-developer-city.html':'city'", "'decision-arena.html':'arena',");
shell = shell.replace('document.documentElement.lang = locale;', "document.documentElement.lang = locale === 'zh' ? 'zh-Hans' : locale;");
shell = shell.replace(/<style id="vamos-header-theme">[\s\S]*?<\/style>/, '');
shell = insertOnce(shell, '</head><body><header>', headerTheme);
const timerFlag = process.argv.indexOf('--mission-timer');
if (timerFlag !== -1) {
  const timer = await readFile(new URL('./mission-timer.js', import.meta.url), 'utf8');
  pages.city = insertOnce(pages.city,'const drawBeforeSave=render;',timer + '\n');
  pages.city = insertOnce(pages.city,'</head>',`<style id="mission-timer-theme">
.mission-countdown{display:grid;gap:8px;padding:11px;border:1px solid #916747;border-radius:13px;background:#fff0ca}
.mission-clock-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
#missionSeconds{background:#194d40;color:#fff9e5;padding:3px 10px;border-radius:7px;font-weight:850;font-variant-numeric:tabular-nums}
.mission-low #missionSeconds,[data-state=expired] #missionSeconds{background:#8b2924}
.mission-actions-locked{display:none!important}
</style>`);
  const experiment = shell.replace(pagesPattern, () =>
    'const pages=' + JSON.stringify(pages).replaceAll('<','\\u003c') + ';\nconst frames')
    .replaceAll('vamos.preview.activation-living-money.','vamos.preview.mission-timer.');
  const output = process.argv[timerFlag + 1] || new URL('../../VAMOS-TIMER.html',import.meta.url);
  await writeFile(output,experiment);
} else {
  for (const file of files) await writeFile(file, shell);
}
