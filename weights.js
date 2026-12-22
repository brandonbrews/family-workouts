// Weights over time: a small chart for each weighted exercise, in pounds or as a percent of body weight.
// Uses the page's globals: R, pid, A, $, API, ld, today, days, pick, and from edit.js: escH, plain, niceDate, flush.
//
// Body weights are kept in the Sheet behind the family PIN, like names. Never put them in this repo.
// The percent uses the body weight logged closest to each workout's date.

let WT = null;        // {id, lifts, body, state, note, chosen} for the screen that's open
let wtUnit = 'lb';

const cacheKey = id => 'wk_weights_' + id;
const lifted = id => ld('log').filter(x => x.person === id && x.load > 0 && x.reps > 0);
// Only people who lift something get the button. Bodyweight-only kids have nothing to chart.
const usesWeights = id => lifted(id).length > 0 || days(id).some(d => d.ex.some(e => e.load));
const weightsButton = id => usesWeights(id)
  ? `<button class="day" onclick="weights()">📈 Weights over time<br><small class="mute">Charts of what you lift</small></button>` : '';

function weights(){
  const id = pid, saved = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null');
  WT = {id, lifts: lifted(id), body: saved ? saved.body : [], state: 'loading', note: '', chosen: {}};
  plain(); A.classList.add('wide'); drawWeights();
  loadWeights(id);
}
async function loadWeights(id){
  await flush();   // so a workout that was just finished is counted
  let got = null;
  try {
    const r = await fetch(API + '/weights?person=' + encodeURIComponent(id), {headers: {'X-Pin': localStorage.getItem('familyPin') || ''}});
    if (r.ok) got = await r.json();
  } catch (e) {}
  if (got) localStorage.setItem(cacheKey(id), JSON.stringify({body: got.body}));
  if (!weightsOpen(id)) return;
  if (!got) WT.state = 'offline';
  else {
    WT.state = 'ok'; WT.body = got.body; WT.chosen = {};
    // Workouts still waiting to be sent are only on this device, so keep using its own log until they're through.
    if (!ld('outbox').some(x => x.session.person === id)) WT.lifts = got.lifts;
  }
  const lb = $('wblb').value, day = $('wbday').value;   // keep anything typed while this was loading
  if (lb) WT.open = true;
  drawWeights(); $('wblb').value = lb; $('wbday').value = day;
}
const weightsOpen = id => WT && WT.id === id && pid === id && !!$('wthead');

const dayNum = d => Date.parse(d + 'T12:00:00Z') / 864e5;
function bodyOn(date){
  let best = null;
  for (const b of WT.body) if (!best || Math.abs(dayNum(b.date) - dayNum(date)) < Math.abs(dayNum(best.date) - dayNum(date))) best = b;
  return best && best.lb;
}
// One point per exercise per day: the heaviest set, and the most reps done at that weight.
function liftSeries(){
  const by = new Map();
  for (const x of WT.lifts) {
    if (!by.has(x.ex)) by.set(x.ex, {ex: x.ex, name: x.name, points: new Map()});
    const g = by.get(x.ex), p = g.points.get(x.date);
    g.name = x.name;
    if (!p || x.load > p.load || (x.load === p.load && x.reps > p.reps)) g.points.set(x.date, {date: x.date, load: x.load, reps: x.reps});
  }
  return [...by.values()].map(g => ({...g, points: [...g.points.values()].sort((a, b) => a.date < b.date ? -1 : 1)
    .map(p => { const lb = bodyOn(p.date); return {...p, pct: lb ? p.load / lb * 100 : null}; })}))
    .sort((a, b) => { const x = a.points[a.points.length - 1].date, y = b.points[b.points.length - 1].date; return x < y ? 1 : x > y ? -1 : a.name.localeCompare(b.name); });
}
const num1 = n => String(+n.toFixed(1));
const pctText = p => p.pct == null ? '' : `${Math.round(p.pct)}% of body weight`;
const longDate = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric', ...(d.slice(0, 4) === today().slice(0, 4) ? {} : {year: 'numeric'})});

function drawWeights(){
  const list = liftSeries(), hasBody = WT.body.length > 0, now = WT.body[WT.body.length - 1], unit = hasBody ? wtUnit : 'lb';
  const dates = list.flatMap(g => g.points.map(p => p.date)).sort(), span = [dates[0], dates[dates.length - 1]];
  WT.list = list; WT.unit = unit; WT.span = span;
  A.innerHTML = `<button class="ghost" onclick="pick(pid)">‹ Back</button><h2 id="wthead">${escH(R.people[pid].name)}’s weights over time</h2>
    ${WT.state === 'loading' ? '<p class="mute">Checking for workouts from other devices…</p>' : WT.state === 'offline' ? '<p class="mute">Couldn’t check the shared log, so this may only show workouts from this device.</p>' : ''}
    <details class="wtbody" id="wtbody"${WT.open || (WT.state === 'ok' && !hasBody) ? ' open' : ''} ontoggle="WT.open=this.open"><summary><span>${hasBody ? `Body weight: <b>${num1(now.lb)} lb</b> <span class="mute">on ${longDate(now.date)}</span>` : 'Add your body weight to see lifts as a percent of it'}</span></summary>
      <div class="row"><label>Pounds<input class="small" id="wblb" type="number" inputmode="decimal" min="1" max="999" step="any"></label><label>Day<input class="small" id="wbday" type="date" value="${today()}" max="${today()}"></label></div>
      <button class="sec2" id="wbsave" onclick="saveBody()">Save body weight</button>
      ${hasBody ? `<table>${WT.body.slice().reverse().map(b => `<tr><td>${niceDate(b.date)}</td><td align="right">${num1(b.lb)} lb</td><td align="right"><button class="ghost" aria-label="Remove body weight from ${niceDate(b.date)}" onclick="dropBody('${b.date}')">✕</button></td></tr>`).join('')}</table>` : ''}
    </details><p class="hint" id="wbmsg" role="status">${WT.note}</p>` +
    (!list.length ? `<p>${WT.state === 'loading' ? '' : 'No weights logged yet. Type the weight when you log a set and it will show up here.'}</p>` :
    `<div class="unit" role="group" aria-label="Show weights as">${[['lb', 'Pounds'], ['pct', '% of body weight']].map(([k, t]) => `<button aria-pressed="${unit === k}" class="${unit === k ? 'on' : ''}" onclick="setUnit('${k}')">${t}</button>`).join('')}</div>
     <p class="mute">Each dot is your heaviest set that day. Tap a chart to see that day.${unit === 'pct' ? ' Percent uses the body weight you logged closest to that day.' : ''}</p>
     <div class="lifts">${list.map((g, k) => `<section class="lift"><b>${escH(g.name)}</b><div id="wr${k}" aria-live="polite"></div><div id="wc${k}" class="plot" tabindex="0" role="group" aria-label="${escH(g.name)} chart. Use the left and right arrow keys to move between days." onpointerdown="pointAt(${k},event)" onpointermove="pointAt(${k},event)" onkeydown="pointKey(${k},event)"></div>
       <details><summary>Show the numbers</summary><table><tr><th>Day</th><th>Pounds</th><th>Reps</th>${hasBody ? '<th>% of body</th>' : ''}</tr>${g.points.slice().reverse().map(p => `<tr><td>${longDate(p.date)}</td><td>${num1(p.load)}</td><td>${p.reps}</td>${hasBody ? `<td>${Math.round(p.pct)}%</td>` : ''}</tr>`).join('')}</table></details></section>`).join('')}</div>`);
  list.forEach((g, k) => drawLift(k));
}
function setUnit(u){
  if (u === 'pct' && !WT.body.length) { $('wtbody').open = true; $('wbmsg').textContent = 'Add your body weight first.'; $('wblb').focus(); return; }
  const y = scrollY; wtUnit = u; WT.note = ''; drawWeights(); scrollTo(0, y);
}

// ---------- One chart ----------
const BOX = {w: 320, h: 150, l: 40, r: 12, t: 10, b: 24};
// Round gridlines around the values. The range has a minimum size so that one 5 lb step doesn't look like a cliff.
function scaleFor(vals, unit){
  let lo = Math.min(...vals), hi = Math.max(...vals); const least = unit === 'lb' ? 20 : 10;
  if (hi - lo < least) { const mid = (hi + lo) / 2; lo = Math.max(0, mid - least / 2); hi = lo + least; }
  const step = [5, 10, 20, 25, 50, 100, 200, 500].find(n => (hi - lo) / n <= 3) || 1000;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  return {lo, hi, ticks: Array.from({length: Math.round((hi - lo) / step) + 1}, (_, k) => lo + k * step)};
}
function drawLift(k){
  const {points} = WT.list[k], unit = WT.unit, [from, to] = WT.span.map(dayNum), {w, h, l, r, t, b} = BOX;
  const val = p => unit === 'lb' ? p.load : p.pct, sc = scaleFor(points.map(val), unit);
  const x = p => to === from ? (l + w - r) / 2 : l + 6 + (dayNum(p.date) - from) / (to - from) * (w - r - l - 12);
  const y = v => h - b - (v - sc.lo) / (sc.hi - sc.lo) * (h - b - t);
  WT.list[k].xs = points.map(x);
  const n = WT.chosen[k] ?? points.length - 1, p = points[n], first = points[0], last = points[points.length - 1];
  const gain = last.load - first.load, line = points.map((q, j) => (j ? 'L' : 'M') + x(q).toFixed(1) + ' ' + y(val(q)).toFixed(1)).join('');
  $('wr' + k).innerHTML = `<span class="now">${unit === 'pct' ? `${Math.round(p.pct)}%` : `${num1(p.load)} lb`}</span> <span class="mute">${unit === 'pct' ? `${num1(p.load)} lb` : pctText(p)}${unit === 'pct' || p.pct != null ? ' · ' : ''}${p.reps} rep${p.reps === 1 ? '' : 's'} · ${longDate(p.date)}</span>`;
  $('wc' + k).innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${points.length} day${points.length === 1 ? '' : 's'}, from ${num1(first.load)} to ${num1(last.load)} pounds${gain ? `, ${gain > 0 ? 'up' : 'down'} ${num1(Math.abs(gain))}` : ''}">` +
    sc.ticks.map(v => `<line class="gridl" x1="${l}" x2="${w - r}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}${unit === 'pct' ? '%' : ''}</text>`).join('') +
    (to === from ? `<text x="${(l + w - r) / 2}" y="${h - 6}" text-anchor="middle">${longDate(WT.span[0])}</text>`
      : `<text x="${l}" y="${h - 6}">${longDate(WT.span[0])}</text><text x="${w - r}" y="${h - 6}" text-anchor="end">${longDate(WT.span[1])}</text>`) +
    (WT.chosen[k] == null ? '' : `<line class="cross" x1="${x(p)}" x2="${x(p)}" y1="${t}" y2="${h - b}"/>`) +
    `<path d="${line}"/>` + points.map((q, j) => points.length > 40 && j !== n ? '' : `<circle cx="${x(q)}" cy="${y(val(q))}" r="${j === n ? 5.5 : 4}"/>`).join('') + `</svg>`;
}
function choose(k, n){ if (WT.chosen[k] !== n) { WT.chosen[k] = n; drawLift(k); } }
function pointAt(k, ev){
  const at = $('wc' + k).getBoundingClientRect(), px = (ev.clientX - at.left) / at.width * BOX.w, xs = WT.list[k].xs;
  let n = 0; xs.forEach((v, j) => { if (Math.abs(v - px) < Math.abs(xs[n] - px)) n = j; });
  choose(k, n);
}
function pointKey(k, ev){
  const move = {ArrowLeft: -1, ArrowRight: 1}[ev.key]; if (!move) return;
  ev.preventDefault(); const last = WT.list[k].points.length - 1;
  choose(k, Math.max(0, Math.min(last, (WT.chosen[k] ?? last) + move)));
}

// ---------- Body weight ----------
function saveBody(){
  const lb = +$('wblb').value, date = $('wbday').value, say = m => { $('wbmsg').textContent = m; };
  if (!(lb > 0 && lb < 1000)) return say('Type your weight in pounds.');
  if (!date || date > today()) return say('Pick today or a day before it.');
  sendBody(date, lb, 'Body weight saved.');
}
function dropBody(date){ if (confirm(`Remove the body weight from ${niceDate(date)}?`)) sendBody(date, 0, 'Body weight removed.'); }
// Saving a day that already has one replaces it. 0 removes it.
async function sendBody(date, lb, done){
  const id = pid, btn = $('wbsave'); btn.disabled = true; $('wbmsg').textContent = 'Saving…';
  let ok = false;
  try {
    const r = await fetch(API + '/weights', {method: 'POST', headers: {'X-Pin': localStorage.getItem('familyPin') || '', 'Content-Type': 'text/plain'}, body: JSON.stringify({person: id, date, lb})});
    ok = r.ok;
  } catch (e) {}
  if (!weightsOpen(id)) return;
  if (!ok) { btn.disabled = false; $('wbmsg').textContent = 'That didn’t save. Check the internet and try again.'; return; }
  WT.body = WT.body.filter(b => b.date !== date).concat(lb ? {date, lb} : []).sort((a, b) => a.date < b.date ? -1 : 1);
  localStorage.setItem(cacheKey(id), JSON.stringify({body: WT.body}));
  WT.note = done; WT.open = false; drawWeights();
}
