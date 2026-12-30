// Variety in a person's plan, and building up to a first pull-up.
// Uses the page's globals: R, days, ld, and from swaps.js: MOVES, textOf, fitMove, hurts.
//
// Turned on per person here, or with "mix", "pullups", "full" or "light" set to true (or false) on the person in routines.json.
// full: also gets the demanding moves (marked `like` in swaps.js) even though their plan doesn't list one, in the mix and as swaps.
// light: may add light weights when a grown-up is there. For older kids whose plan has no weights.
const EXTRAS = {brandon: ['mix', 'pullups', 'full'], asa: ['mix', 'light'], bowden: ['mix', 'light'], elara: ['mix']};
const gets = (id, what) => R.people[id][what] ?? (EXTRAS[id] || []).includes(what);

// ---------- Mixing up the exercises ----------
// The exercises take turns: the plan's own version the first time, then each of these, then round again. It moves on each time that workout is finished, so a turn is never
// skipped, and every version keeps its own "last time" weight. The first match wins.
const TURNS = [
  [/safety bar|ssb/, ['back_squat']],
  [/trap bar|trap deadlift/, ['bb_rdl']],
  [/\brow\b/, ['kb_row']],
  [/incline.*press/, ['kb_floor', 'bb_ohp', 'db_bench']],
  [/bench.*press/, ['kb_floor', 'db_ohp', 'db_bench']],
  [/push.?up/, ['pushup_slow', 'pushup_stagger']],
  [/split.?squat/, ['goblet_squat', 'db_split_squat']],
  [/bridge/, ['single_bridge', 'side_plank']],
  [/dead ?bug/, ['side_plank', 'plank']],
];
// The same for plans with no weights, and for the smallest kids' plans, which have no counted sets.
const KID_TURNS = [
  [/squat jump|jump squat/, ['skater', 'frog']],
  [/split.?squat/, ['lunge_hold']],
  [/squat/, ['wide_squat', 'squat_reach']],
  [/lunge/, ['back_lunge', 'side_lunge']],
  [/push.?up/, ['kid_wide', 'shoulder_tap']],
  [/side.?plank/, ['bird_dog']],
  [/plank/, ['bear_hold', 'boat']],
  [/superman/, ['swimmer', 'bird_dog']],
  [/wall.?sit/, ['chair_hold']],
  [/\bbear/, ['inchworm', 'spider']],
  [/\bcrab/, ['crab_touch']],
  [/mountain|climber/, ['shoulder_tap', 'bird_dog']],
  [/hollow/, ['dead_bug', 'boat']],
  [/bicycle|bike leg/, ['boat', 'dead_bug']],
  [/bridge/, ['bridge_march', 'single_bridge']],
  [/skip/, ['gallop', 'dance']],
  [/jack/, ['star_jump', 'skater']],
];
const LITTLE_TURNS = [
  [/bunny/, ['kangaroo', 'gallop']],
  [/\bbear/, ['elephant', 'spider']],
  [/flamingo/, ['airplane', 'tiptoe']],
  [/\bcrab/, ['duck', 'inchworm']],
  [/star jump/, ['rocket', 'kangaroo']],
  [/frog/, ['duck', 'rocket']],
  [/inchworm/, ['crab', 'elephant']],
  [/statue|freeze like/, ['tiptoe', 'flamingo']],
  [/dance/, ['freeze_dance']],
];
const timesDone = (id, name) => ld('sessions').filter(x => x.person === id && !x.other && x.workout === name).length;
function mixUp(id, day, plan){
  const n = timesDone(id, day.name);
  const table = plan.some(e => e.load) ? TURNS : plan.some(e => e.kind === 'reps') ? KID_TURNS : LITTLE_TURNS;
  const used = new Set(day.ex.map(e => e.id));
  let mixed = 0;
  const ex = day.ex.map(e => {
    const t = !e.warm && table.find(([re]) => re.test(textOf(e)));
    const turns = t ? [null, ...t[1].filter(x => !MOVES[x].like || gets(id, 'full'))] : [null], to = turns[n % turns.length];
    if (!to || used.has(to)) return e;
    const m = {...fitMove(to, e, e.sets, plan), was: e, mix: 1};
    if (hurts(m).length && !hurts(e).length) return e;
    used.add(to); mixed++; return m;
  });
  return {...day, ex, mixed};
}

// The first time a mixed-in lift comes up there's no weight to go by. For the big ones, start from half of the lift it stands in for.
function firstTime(e){
  if (!e.mix || !e.load) return '';
  const g = /back_squat|bb_rdl/.test(e.id) && suggest(e.was), half = g && Math.round(g.top / 10) * 5;
  return `<p class="hint">First time for this one. ${half ? `Start light, around ${half} lb including the bar.` : 'Start light: the last 2 reps should feel hard but clean.'}</p>`;
}

// ---------- Bike intervals ----------
// The hard rounds build up each time the workout is finished: [rounds, seconds]. Levels (coach.js) also make
// timed moves longer, so these numbers replace what's there: otherwise both would add up.
const ROUNDS = [[5, 20], [5, 25], [6, 25], [6, 30]];
function rampUp(id, day){
  if (!/interval/i.test(day.name)) return day;
  const n = Math.min(timesDone(id, day.name), ROUNDS.length - 1), [sets, secs] = ROUNDS[n];
  return {...day, ex: day.ex.map(e => e.kind === 'timed' && !e.warm && e.sets >= 4 && e.secs <= 60
    ? {...e, sets, secs, rest: Math.max(e.rest || 0, 90), ...(n ? {cue: 'Push hard, about 8 out of 10, then pedal easy through the rest.'} : {})} : e)};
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
    const big = d.ex.findIndex(e => e.load && !e.warm);
    let n = gets(id, 'mix') ? mixUp(id, d, plan) : {...d};
    if (gets(id, 'full')) n = rampUp(id, n);
    if (big >= 0 && gets(id, 'pullups') && !d.ex.some(e => STEPS.includes(e.id))) n.ex = [...n.ex.slice(0, big + 1), stepMove(pullStep(id)), ...n.ex.slice(big + 1)];
    return n;
  });
}

// ---------- Light weights for the older kids ----------
// Off until a grown-up taps the button before a workout, and only for that workout. Two exercises at most, 2 sets each.
// Follows the American Academy of Pediatrics' advice (healthychildren.org, "Strength Training"): from about age 7 or 8, always
// supervised, practice with no weight first, 8 to 15 reps, 2 or 3 days a week, never a heaviest-possible lift, no swinging or throwing.
const LIGHT = [
  [/squat/, /split|jump/, 'kid_goblet'],
  [/superman|swimmer|bird dog|bridge/, null, 'kid_deadlift'],
  [/\bbear|\bcrab|spider|inchworm/, null, 'kid_carry'],
  [/mountain|climber|shoulder tap/, null, 'kid_row'],
];
// A rest day between weight days, and no more than 3 in any 7 days.
function lightReady(){
  const ago = n => { const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const days = new Set(ld('log').filter(r => r.person === pid && LIGHT.some(l => l[2] === r.ex)).map(r => r.date));
  return !days.has(today()) && !days.has(ago(1)) && [2, 3, 4, 5, 6].filter(n => days.has(ago(n))).length < 3;
}
function lightButton(){
  if (!gets(pid, 'light')) return '';
  if (W.light) return `<div class="light on"><p><b>Grown-ups:</b> stay with them. Try each move with no weight first, then use the lightest one you have. They should be able to lift it 15 times with good form. Stop if it hurts.</p><button class="sec2" onclick="toggleLight()">No weights today</button></div>`;
  if (!lightReady()) return '<p class="mute light">Light weights are resting today.</p>';
  return W.ex.some(e => lightFor(e)) ? `<button class="sec2 light" onclick="toggleLight()">🏋️ Grown-up here? Add light weights</button>` : '';
}
function lightFor(e){
  if (e.warm || e.keep || e.skip || e.auto) return null;
  const t = textOf(e), l = LIGHT.find(([re, not]) => re.test(t) && !(not && not.test(t)));
  const m = l && {...fitMove(l[2], e, 2, days(pid).flatMap(d => d.ex)), was: baseOf(e), light: 1};
  return m && !hurts(m).length ? m : null;
}
function toggleLight(){
  if (W.light) { W.ex = W.ex.map(e => e.light ? e.before : e); W.light = 0; }
  else {
    W.light = 1; let n = 0;
    W.ex = W.ex.map(e => { const m = n < 2 && lightFor(e); if (!m || W.ex.some(x => x.id === m.id)) return e; n++; return {...m, before: e}; });
  }
  planScreen();
}
const lightNote = e => e.light ? '<p class="hint">Only with a grown-up next to you. Slow and perfect beats heavy.</p>' : '';
