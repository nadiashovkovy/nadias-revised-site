const DAY = 86400000, WEEKS = 12, KEY = 'twelve-week-year';
// midnight in UTC, so daylight saving never eats an hour
const utc = iso => Date.parse(iso + 'T00:00:00Z');
const todayIso = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };

const weekOf = (today, start) =>
  Math.floor((today - start) / (7 * DAY)) + 1;
const daysLeft = (today, start) =>
  (start + WEEKS * 7 * DAY - today) / DAY;
const scoreOf = (goals, week) => {
  const named = goals.filter(g => g.name);
  const done = named.filter(g => g.done[week]);
  return named.length ? Math.round(done.length / named.length * 100) : 0;
};

const fresh = () => ({ start: '2027-01-04', goals: [1, 2, 3].map(() => ({ name: '', done: {} })) });
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } };
let S = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const $ = id => document.getElementById(id);
const pretty = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const asked = new URLSearchParams(location.search).get('today');

function stats() {
  const today = utc(asked || todayIso()), start = utc(S.start), w = weekOf(today, start), left = daysLeft(today, start);
  const week = Math.min(WEEKS, Math.max(1, w)), score = scoreOf(S.goals, week);
  $('range').textContent = `${pretty(start)} to ${pretty(start + (WEEKS * 7 - 1) * DAY)}`;
  const until = Math.round((start - today) / DAY);
  $('left').textContent = w < 1 ? until : Math.max(0, left);
  $('leftword').textContent = w < 1 ? (until === 1 ? 'day until it starts' : 'days until it starts') : left === 1 ? 'day left' : 'days left';
  $('weekname').textContent = w > WEEKS ? 'finished' : `week ${week} of ${WEEKS}`;
  $('score').textContent = score + '%';
  $('ring').style.setProperty('--p', score);
  $('hint').textContent = S.goals.some(g => g.name) ? 'of this week’s goals' : 'name a goal to start';
  return week;
}

function draw() {
  const now = stats();
  $('start').value = S.start;
  $('goals').replaceChildren(...S.goals.map((g, i) => {
    const box = document.createElement('div');
    box.className = 'goal';
    const name = document.createElement('input');
    name.value = g.name; name.placeholder = `goal ${i + 1}`; name.maxLength = 60;
    name.setAttribute('aria-label', `Goal ${i + 1}`);
    name.oninput = () => { g.name = name.value.trim(); save(); stats(); };
    const row = document.createElement('div');
    row.className = 'weeks';
    for (let w = 1; w <= WEEKS; w++) {
      const b = document.createElement('button');
      b.textContent = w;
      b.setAttribute('aria-pressed', !!g.done[w]);
      b.setAttribute('aria-label', `Goal ${i + 1}, week ${w}`);
      if (w === now) b.className = 'this';
      b.onclick = () => { g.done[w] = !g.done[w]; b.setAttribute('aria-pressed', g.done[w]); save(); stats(); };
      row.append(b);
    }
    box.append(name, row);
    return box;
  }));
}

$('start').onchange = e => {
  if (!e.target.value) return;
  const t = utc(e.target.value), back = (new Date(t).getUTCDay() + 6) % 7;
  S.start = new Date(t - back * DAY).toISOString().slice(0, 10);
  save(); draw();
};
$('reset').onclick = e => {
  const b = e.target;
  if (b.dataset.sure) { S = fresh(); save(); draw(); delete b.dataset.sure; b.textContent = 'Clear everything'; return; }
  b.dataset.sure = 1; b.textContent = 'Press again to clear';
  setTimeout(() => { delete b.dataset.sure; b.textContent = 'Clear everything'; }, 3000);
};
draw();
