const missionTimerLabels = [
  ['Begin mission','Начать миссию','开始任务'],
  ['Mission time','Время миссии','任务时间'],
  ['The whole island shares this time. The countdown starts when you begin.','На все ходы острова даётся одно время. Отсчёт начнётся после старта.','全岛共用这段时间。开始任务后才会倒计时。'],
  ['Time is up','Время вышло','时间到'],
  ['The game made no move when time ran out. Completed islands and rewards are safe.','Когда время вышло, игра не сделала ход за тебя. Пройденные острова и награды сохранены.','时间用完时，游戏不会替你行动。已完成的岛屿和奖励均已保留。'],
  ['Try the island again','Повторить остров','重试岛屿'],
];
for (const [en,ru,zh] of missionTimerLabels) translations[en]={ru,zh};

const missionDurations = [0,60,45,45,45,30];
const missionTimerKey = checkpointKey + '.timer';
let missionClock;
let missionTicker;
try {
  const saved = JSON.parse(localStorage.getItem(missionTimerKey));
  if (missionDurations[s.m] && saved?.island === s.m &&
      Number.isFinite(saved.deadline) && saved.deadline <= Date.now() + missionDurations[s.m] * 1000) {
    missionClock = saved;
  }
} catch {}

function storeMissionClock(clock) {
  missionClock = clock;
  try {
    if (clock) localStorage.setItem(missionTimerKey, JSON.stringify(clock));
    else localStorage.removeItem(missionTimerKey);
  } catch {}
}

const remainingMissionTime = () => Math.max(0, Math.ceil((missionClock.deadline - Date.now()) / 1000));
const formatMissionTime = seconds => String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0');

const untimedAction = action;
action = function (code, stamp) {
  if (!missionDurations[s.m] || tab !== 'quest') return untimedAction(code,stamp);
  if (stamp !== epoch || !missionClock) return;
  if (remainingMissionTime() === 0) {
    render();
    return;
  }
  untimedAction(code,stamp);
};

function retryTimedIsland() {
  const previousCount = s.events.length;
  s.events = s.events.filter(event => event.name !== 'action' || event.mission !== s.m + 1);
  s.attempts -= previousCount - s.events.length;
  if (s.step > 0) s.credits++;
  s.step = 0;
  storeMissionClock(null);
  render();
  $('beginMission').focus();
}

const beforeMissionTimer = renderView;
renderView = function () {
  clearInterval(missionTicker);
  beforeMissionTimer();
  if (missionClock && missionClock.island !== s.m) storeMissionClock(null);
  const duration = missionDurations[s.m];
  if (tab !== 'quest' || !duration) return;

  const actions = view.querySelector('.actions');
  const active = Boolean(missionClock);
  const seconds = active ? remainingMissionTime() : duration;
  const expired = active && seconds === 0;
  actions.classList.toggle('mission-actions-locked', !active || expired);
  const panel = document.createElement('section');
  panel.className = 'mission-countdown';
  panel.dataset.state = expired ? 'expired' : active ? 'running' : 'ready';
  panel.innerHTML = '<div class="mission-clock-head"><strong>Mission time</strong><span id="missionSeconds" role="timer" aria-live="off" data-no-translate></span></div>';
  panel.querySelector('#missionSeconds').textContent = formatMissionTime(seconds);
  if (!active) {
    panel.insertAdjacentHTML('beforeend','<p>The whole island shares this time. The countdown starts when you begin.</p>' + btn('beginMission','Begin mission','primary'));
  }
  if (expired) {
    panel.insertAdjacentHTML('beforeend','<p role="status"><strong>Time is up</strong></p><p>The game made no move when time ran out. Completed islands and rewards are safe.</p><p class="mission-strategy"></p>' + btn('retryMission','Try the island again','primary'));
    panel.querySelector('.mission-strategy').textContent = hints[s.m][s.step];
  }
  actions.before(panel);
  if (!active) {
    bind('beginMission',() => {
      storeMissionClock({island:s.m,deadline:Date.now() + duration * 1000});
      render();
      view.querySelector('[data-action]').focus();
    });
  } else if (expired) {
    bind('retryMission',retryTimedIsland);
  } else {
    missionTicker = setInterval(() => {
      const secondsLeft = remainingMissionTime();
      if (!secondsLeft) {
        const focusWasInActions = actions.contains(document.activeElement);
        render();
        if (focusWasInActions) $('retryMission').focus();
      } else {
        const clock = $('missionSeconds');
        const value = formatMissionTime(secondsLeft);
        if (clock.textContent !== value) clock.textContent = value;
        clock.closest('.mission-countdown').classList.toggle('mission-low',secondsLeft <= 10);
      }
    },250);
  }
};
