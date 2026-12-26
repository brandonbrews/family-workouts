// Fixing mistakes: step back a set during a workout, and edit or delete a finished one.
// Uses the page's globals: R, pid, W, i, s, A, $, timer, ld, sv, fmt, today, show, home, pick, flush, sendingId, ACTS.
//
// Every finished workout has an id (sid) shared by its session and its rows in the log on this device.
// A change to a workout that hasn't been sent yet is made in the outbox. A change to one that has been sent
// goes to the Worker's /edit as {old, new}; the Worker finds the old rows in the Sheet and swaps them.

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const escH = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rowsOf = sid => ld('log').filter(x => x.sid === sid);

// How many workouts the outbox will add to a person's shared count (dates on or after `from`) once it's sent.
function pendingCount(id, from = ''){
  return ld('outbox').filter(x => x.session.person === id).reduce((n, x) =>
    n + (x.sets.length && x.session.date >= from ? 1 : 0) - (x.edit && x.old.session.date >= from ? 1 : 0), 0);
}

// Workouts saved before this feature have no ids. Work out which log rows belong to each one.
function addIds(){
  const S = ld('sessions'), q = ld('outbox');
  if (S.every(x => x.sid) && q.every(x => x.qid)) return;
  const L = ld('log');
  for (const ss of S) {
    if (ss.sid) continue;
    ss.sid = newId();
    // One attempt = rows for this workout up to the first repeated set. Quit attempts are in the log too, but are shorter.
    const mine = L.filter(r => !r.sid && r.person === ss.person && r.workout === ss.workout), runs = [];
    let seen;
    for (const r of mine) {
      const k = r.ex + ':' + r.set;
      if (!runs.length || seen.has(k)) { runs.push([]); seen = new Set(); }
      seen.add(k); runs[runs.length - 1].push(r);
    }
    const sameDay = mine.filter(r => r.date === ss.date);
    const run = runs.find(x => x.length === ss.sets && x[x.length - 1].date === ss.date)
      || (sameDay.length >= ss.sets ? sameDay.slice(-ss.sets) : []);
    run.forEach(r => { r.sid = ss.sid; });
  }
  const used = new Set();
  for (const x of q.slice().reverse()) {
    if (x.qid) continue;
    x.qid = newId();
    const m = S.slice().reverse().find(y => !used.has(y.sid) && ['date', 'person', 'workout', 'sets'].every(k => y[k] === x.session[k]));
    if (m) { used.add(m.sid); x.session.sid = m.sid; }
  }
  sv('log', L); sv('sessions', S); sv('outbox', q);
}

// Save a finished workout with new rows (or no rows, which deletes it).
function saveEdit(sid, date, rows){
  const S = ld('sessions'), at = S.findIndex(x => x.sid === sid); if (at < 0) return;
  const was = S[at], old = {session: {...was}, sets: rowsOf(sid)};
  const session = {...was, date, sets: rows.length};
  const sets = rows.map(r => ({...r, sid, date: date === was.date ? r.date : date}));
  if (date === was.date && JSON.stringify(sets) === JSON.stringify(old.sets)) return;

  if (sets.length) S[at] = session; else S.splice(at, 1);
  sv('sessions', S);
  const L = ld('log'), first = L.findIndex(x => x.sid === sid), kept = L.filter(x => x.sid !== sid);
  kept.splice(first < 0 ? kept.length : first, 0, ...sets);
  if (date !== was.date) kept.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);   // "last time" weights read the newest rows
  sv('log', kept);

  const q = ld('outbox');
  let k = q.length - 1; while (k >= 0 && !(q[k].session.sid === sid && q[k].qid !== sendingId)) k--;
  if (k < 0) q.push({qid: newId(), edit: 1, old, session, sets});
  else if (!q[k].edit && !sets.length) q.splice(k, 1);
  else { q[k].session = session; q[k].sets = sets; }
  sv('outbox', q); flush();
}

// ---------- Shared history ----------
// The Sheet has everyone's workouts from every device. syncHistory copies one person's newest ones here, so past workouts,
// "last time" weights and the up-next day are the same everywhere. Sessions known to be in the Sheet are marked `synced`:
// if one of those is no longer there, it was changed or deleted on another device.
let conflict = null;   // whose edit was refused because the workout had already changed on another device
const planLocal = id => ld('sessions').filter(x => x.person === id && !x.other).length;
const planExtra = () => JSON.parse(localStorage.getItem('wk_planextra') || '{}');   // plan workouts too old to be copied here
const planDone = id => Math.max(0, planLocal(id) + (planExtra()[id] || 0));
// Resolves to 'changed', 'same', or 'offline' when the shared log can't be read (or still has edits waiting to be sent).
async function syncHistory(id){
  await flush();
  const waiting = () => ld('outbox').some(x => x.session.person === id), at = flushes, pin = localStorage.getItem('familyPin');
  if (!pin || waiting()) return 'offline';
  try {
    const r = await fetch(API + '/history?person=' + encodeURIComponent(id), {headers: {'X-Pin': pin}});
    if (!r.ok) return 'offline';
    const H = await r.json();
    if (at !== flushes || waiting() || ED) return 'same';   // something was saved or opened meanwhile, so this copy may be old
    return mergeHistory(id, H) ? 'changed' : 'same';
  } catch (e) { return 'offline'; }
}
function mergeHistory(id, H){
  const S = ld('sessions'), L = ld('log'), before = planDone(id), drop = new Set(), add = [], keep = [];
  const key = (ss, rows) => JSON.stringify([ss.date, ss.workout, ss.sets, rows.map(r => [r.date, r.ex, r.name, r.set, r.reps, r.load, r.secs])]);
  const bySid = new Map(); for (const r of L) if (r.sid) bySid.set(r.sid, (bySid.get(r.sid) || []).concat(r));
  const local = S.filter(x => x.person === id).map(ss => ({ss, key: key(ss, bySid.get(ss.sid) || [])}));
  const claim = test => { const x = local.find(x => !x.used && test(x)); if (x) x.used = 1; return x; };
  const found = H.sessions.map(h => { const k = key(h, h.rows); return claim(x => x.key === k); });
  H.sessions.forEach((h, n) => {
    const same = found[n], x = same || claim(x => x.ss.date === h.date && x.ss.workout === h.workout);
    if (x && (same || !h.rows.length)) { keep.push({...x.ss, synced: 1}); return; }
    const sid = x ? x.ss.sid : newId(); drop.add(sid);
    keep.push({date: h.date, person: id, workout: h.workout, sets: h.sets, sid, synced: 1, ...(h.rows[0] && h.rows[0].ex.startsWith('other_') ? {other: 1} : {})});
    for (const r of h.rows) add.push({...r, person: id, workout: h.workout, sid});
  });
  // With more than the newest 60 in the Sheet, older ones here are left alone.
  const since = H.more ? H.sessions[0].date : '';
  for (const x of local) if (!x.used) { if (x.ss.synced && x.ss.date > since) drop.add(x.ss.sid); else keep.push(x.ss); }
  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  sv('sessions', S.filter(x => x.person !== id).concat(keep).sort(byDate));
  if (drop.size) sv('log', L.filter(r => !drop.has(r.sid)).concat(add).sort(byDate));
  const extra = planExtra(), unsent = keep.filter(x => !x.synced && !x.other).length;
  extra[id] = H.plan + unsent - planLocal(id); localStorage.setItem('wk_planextra', JSON.stringify(extra));
  return drop.size > 0 || before !== planDone(id);
}

// ---------- During a workout ----------
const backButton = () => W.rows.length ? `<button class="ghost" onclick="stepBack()">↩ Back a set</button>` : '';
// Undo the last logged set and show it again, with the numbers that were typed in.
function stepBack(){
  if (!W.rows.length) return;
  const row = W.rows.pop(); [i, s] = W.pos.pop(); W.redo[i + ':' + s] = row;
  if (!W.saved) {   // a finished workout that was reopened only changes when it's finished again
    const L = ld('log'); let k = L.length - 1; while (k >= 0 && !(L[k].sid === W.sid && L[k].ex === row.ex && L[k].set === row.set)) k--;
    if (k >= 0) { L.splice(k, 1); sv('log', L); }
  }
  show();
}
function quit(){
  if (!confirm(!W.saved ? 'End this workout?' : W.rows.length
    ? 'End this workout? Only the sets you’ve kept will stay in it.' : 'End this workout? It has no sets left, so it will be deleted.')) return;
  if (W.saved) saveEdit(W.sid, W.date, W.rows);
  home();
}

// ---------- After a workout ----------
function plain(){ clearInterval(timer); A.classList.remove('wide', 'twocol'); scrollTo(0, 0); }
const niceDate = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'});
function past(note, state){
  plain(); ED = null;
  const log = ld('log'), list = ld('sessions').map((x, k) => ({...x, k})).filter(x => x.person === pid && log.some(r => r.sid === x.sid))
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.k - a.k).slice(0, 30);
  A.innerHTML = `<button class="ghost" onclick="pick(pid)">‹ Back</button><h2>${escH(R.people[pid].name)}’s past workouts</h2>
    ${note ? `<p class="hint" role="status">${note}</p>` : ''}<p class="mute" id="pasthead">${list.length ? 'Tap one to fix or delete it. ' : state && state !== 'offline' ? 'None yet. ' : ''}${!state ? 'Checking for workouts from other devices…' : state === 'offline' ? 'Couldn’t check the shared log, so this may only show workouts from this device.' : ''}</p>` +
    list.map(x => `<button class="day" onclick="editWorkout('${x.sid}')">${escH(x.workout)}<br><small class="mute">${niceDate(x.date)} · ${x.other ? escH(log.find(r => r.sid === x.sid).name) : x.sets + ' set' + (x.sets === 1 ? '' : 's')}</small></button>`).join('');
  if (state) return;
  const id = pid;
  syncHistory(id).then(r => {
    if (pid !== id || !$('pasthead')) return;
    if (conflict === id && r !== 'offline') { conflict = null; note = 'That workout was already changed on another device, so your change wasn’t saved. Here’s the latest.'; }
    const y = scrollY; past(note, r); scrollTo(0, y);
  });
}

let ED = null;
// Which boxes a row needs: reps (with or without weight), a time, or nothing for "Did it!" moves.
function kindOf(r){
  if (r.ex.startsWith('other_')) return 'min';
  const e = planned(r.ex);
  if (e) return e.kind === 'timed' ? 'secs' : e.kind === 'reps' ? 'reps' : 'done';
  return r.secs ? 'secs' : r.reps || r.load ? 'reps' : 'done';   // a move that's no longer in anyone's plan
}
function planned(ex){
  for (const p of Object.values(R.people)) {
    const all = (p.days || []).flatMap(d => d.ex).concat(p.more ? [...(p.more.warmup || []), ...(p.more.add || []).flat()] : []);
    const e = all.find(x => x && x.id === ex); if (e) return e;
  }
  return swapMove(ex);   // swapped in from swaps.js
}
function editWorkout(sid){
  const ss = ld('sessions').find(x => x.sid === sid); if (!ss) return past();
  ED = {sid, ss, date: ss.date, groups: []};
  for (const row of rowsOf(sid)) {
    let g = ED.groups[ED.groups.length - 1];
    if (!g || g.ex !== row.ex) ED.groups.push(g = {ex: row.ex, name: row.name, sets: []});
    g.sets.push({row, kind: kindOf(row), weight: !!row.load || !!(planned(row.ex) || {}).load || canLoad({id: row.ex, name: row.name, kind: kindOf(row)}, usesWeights(ss.person)), gone: false});
  }
  if (ss.other) {   // miles are kept in the name, like "Run, 3.1 mi"
    const g = ED.groups[0], m = g.name.match(/^(.*), ([\d.]+) mi$/);
    ED.what = m ? m[1] : g.name; ED.miles = m ? +m[2] : 0; ED.hasMiles = !!m || ACTS.some(a => a[2] && a[1] === ED.what);
  }
  plain(); drawEdit();
}
function drawEdit(){
  const box = (g, k, f, label, v) => `<label>${label}<input type="number" inputmode="decimal" min="0" step="any" value="${v}" oninput="editSet(${g},${k},'${f}',this.value)"></label>`;
  A.innerHTML = `<button class="ghost" onclick="past()">‹ Back without saving</button><h2>Edit ${escH(ED.ss.workout)}</h2>
    <div class="row"><label>Day<input type="date" class="small" value="${ED.date}" max="${today()}" onchange="ED.date=this.value"></label></div>` +
    ED.groups.map((g, a) => {
      const all = g.sets.every(x => x.gone);
      return `<section class="edex"><div class="edhead"><b>${escH(g.name)}</b>${ED.ss.other ? '' : `<button class="ghost" onclick="editSkip(${a})">${all ? 'Put it back' : 'Didn’t do it'}</button>`}</div>` +
        g.sets.map((x, k) => `<div class="edset${x.gone ? ' gone' : ''}">${ED.ss.other ? '' : `<span>Set ${k + 1}</span>`}` +
          (x.gone ? '<em>Removed</em>'
            : x.kind === 'reps' ? box(a, k, 'reps', 'Reps', x.row.reps) + (x.weight ? box(a, k, 'load', 'Pounds', x.row.load) : '')
            : x.kind === 'secs' ? box(a, k, 'secs', 'Seconds', x.row.secs)
            : x.kind === 'min' ? box(a, k, 'min', 'Minutes', +(x.row.secs / 60).toFixed(2)) + (ED.hasMiles ? `<label>Miles<input type="number" inputmode="decimal" min="0" step="any" value="${ED.miles || ''}" oninput="ED.miles=+this.value"></label>` : '')
            : '<em>Done</em>') +
          (ED.ss.other ? '' : `<button class="ghost" aria-label="${x.gone ? 'Put back' : 'Remove'} set ${k + 1} of ${escH(g.name)}" onclick="editGone(${a},${k})">${x.gone ? '↩' : '✕'}</button>`) + `</div>`).join('') +
        (ED.ss.other ? '' : `<button class="ghost" onclick="editAdd(${a})">+ Add a set</button>`) + `</section>`;
    }).join('') +
    `<p class="hint" id="ederr" role="alert"></p><button class="pri" onclick="editSave()">Save changes</button>
     <button class="ghost del" onclick="editDelete()">Delete this workout</button>`;
}
function editSet(g, k, f, v){ const r = ED.groups[g].sets[k]; if (f === 'min') r.row = {...r.row, secs: Math.round(+v * 60)}; else r.row = {...r.row, [f]: f === 'load' ? +v : Math.round(+v)}; }
function editGone(g, k){ const x = ED.groups[g].sets[k]; x.gone = !x.gone; drawEdit(); }
function editSkip(g){ const S = ED.groups[g].sets, back = S.every(x => x.gone); S.forEach(x => { x.gone = !back; }); drawEdit(); }
function editAdd(g){ const S = ED.groups[g].sets, x = S[S.length - 1]; S.push({...x, row: {...x.row}, gone: false}); drawEdit(); }
function editSave(){
  const bad = m => { $('ederr').textContent = m; };
  if (!ED.date || ED.date > today()) return bad('Pick today or a day before it.');
  const rows = [];
  for (const g of ED.groups) {
    let n = 0;
    for (const x of g.sets) if (!x.gone) {
      if (![x.row.reps, x.row.load, x.row.secs].every(v => v >= 0 && isFinite(v))) return bad(`Check the numbers for ${g.name}.`);
      if (x.kind === 'min' && !x.row.secs) return bad('Type how many minutes it took.');
      rows.push({...x.row, set: ++n, secs: x.kind === 'secs' || x.kind === 'min' ? x.row.secs : 0});   // a runaway timer once saved times on rep moves
    }
  }
  if (ED.ss.other) { if (!(ED.miles >= 0)) return bad('Check the miles.'); rows[0].name = ED.what + (ED.miles ? `, ${ED.miles} mi` : ''); }
  if (!rows.length) return editDelete();
  saveEdit(ED.sid, ED.date, rows); past('Changes saved.');
}
function editDelete(){
  if (!confirm('Delete this whole workout? It will stop counting for the week and the leaderboard.')) return;
  saveEdit(ED.sid, ED.ss.date, []); past('Workout deleted.');
}
