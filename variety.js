// Variety in a person's plan, and building up to a first pull-up.
// Uses the page's globals: R, days, ld, and from swaps.js: MOVES, textOf, fitMove, hurts.
//
// Turned on per person here, or with "mix": true / "pullups": true (or false) on the person in routines.json.
const EXTRAS = {brandon: ['mix', 'pullups']};
const gets = (id, what) => R.people[id][what] ?? (EXTRAS[id] || []).includes(what);

// ---------- Mixing up the exercises ----------
// The big squat and deadlift stay put, so their weights can climb. The others take turns: the plan's own version the
// first time, then each of these, then round again. It moves on each time that workout is finished, so a turn is never
// skipped, and every version keeps its own "last time" weight. The first match wins.
const TURNS = [
  [/\brow\b/, ['kb_row']],
  [/incline.*press/, ['kb_floor', 'db_bench']],
  [/bench.*press/, ['db_bench', 'kb_floor']],
  [/push.?up/, ['pushup_slow', 'pushup_stagger']],
  [/split.?squat/, ['goblet_squat', 'db_split_squat']],
  [/bridge/, ['single_bridge', 'side_plank']],
  [/dead ?bug/, ['side_plank', 'plank']],
];
const timesDone = (id, name) => ld('sessions').filter(x => x.person === id && !x.other && x.workout === name).length;
function mixUp(id, day, plan){
  const n = timesDone(id, day.name);
  let mixed = 0;
  const ex = day.ex.map(e => {
    const t = !e.warm && TURNS.find(([re]) => re.test(textOf(e))), to = t && [null, ...t[1]][n % (t[1].length + 1)];
    if (!to || day.ex.some(x => x.id === to)) return e;
    const m = {...fitMove(to, e, e.sets, plan), was: e, mix: 1};
    if (hurts(m).length && !hurts(e).length) return e;
    mixed++; return m;
  });
  return {...day, ex, mixed};
}

// ---------- Building up to a pull-up ----------
// Seven steps, done on each day that has weights, right after the first big lift. Hitting the goal on all 3 sets in two
// workouts moves the person up a step. It's worked out from the log, so it's the same on every device.
// The swap button offers the step below and the step above, and a harder step counts if they hit its goal twice.
const STEPS = ['hang_feet', 'dead_hang', 'hang_shrug', 'inverted_row', 'pull_up_feet', 'pull_up_slow', 'pull_up'], STEP_SETS = 3, STEP_REPS = {pull_up: 3};
const stepMove = n => {
  const id = STEPS[n], m = {id, ...MOVES[id]};
  if (STEP_REPS[id]) m.reps = STEP_REPS[id];
  return {...m, sets: STEP_SETS, rest: 75, vary: 1, step: n + 1};
};
function pullStep(id){
  let at = 0;
  STEPS.forEach((ex, n) => {
    const goal = stepMove(n), by = new Map();
    for (const r of ld('log')) if (r.person === id && r.ex === ex) { const k = r.sid || r.date; by.set(k, (by.get(k) || []).concat(r)); }
    const hit = [...by.values()].filter(rows => rows.length >= STEP_SETS && rows.every(r => goal.kind === 'timed' ? r.secs >= goal.secs : r.reps >= goal.reps)).length;
    // Someone who has worked on a step three times has clearly reached it, even if the older steps are no longer in the log.
    if (hit >= 2) at = Math.min(n + 1, STEPS.length - 1); else if (by.size >= 3) at = Math.max(at, n);
  });
  return at;
}
const stepNote = e => `Pull-up step ${e.step} of ${STEPS.length}`;
const stepHint = e => e.step ? `<p class="hint">${stepNote(e)}.${e.step < STEPS.length ? ' Hit every set in two workouts to move up.' : ''}</p>` : '';

// The days as they'll be done next: the plan plus whatever this person has turned on.
function nextDays(id){
  const D = days(id), plan = D.flatMap(d => d.ex);
  return D.map(d => {
    const big = d.ex.findIndex(e => e.load && !e.warm); if (big < 0) return d;
    const n = gets(id, 'mix') ? mixUp(id, d, plan) : {...d};
    if (gets(id, 'pullups') && !d.ex.some(e => STEPS.includes(e.id))) n.ex = [...n.ex.slice(0, big + 1), stepMove(pullStep(id)), ...n.ex.slice(big + 1)];
    return n;
  });
}
