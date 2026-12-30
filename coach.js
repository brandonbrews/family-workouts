// Coaching: form demos, "count with me" pacing, levels that grow with practice,
// and the webcam coach that counts reps and calls out rushing and form slips.
// Uses the page's globals: R, pid, W, i, s, A, $, logSet, show, ding, unlock, ld, sv, LB, today, monday.

// ---------- Levels: workouts get a little longer and harder the more you do them ----------
// Every 4 finished workouts is a new level (shown from Level 1). Each level adds about 10% more reps to
// bodyweight moves (up to +50%) and 5 more seconds to holds (up to +60%). Level 4 adds a set to every move, level 7 another.
// Weighted lifts keep their reps: their weight already goes up 5 lb whenever every rep is hit.
// If you came up short on a move last time (on this device), that move stays a level lower until you hit it.
const PER_LEVEL = 4;
function workoutsDone(id){
  const pend = pendingCount(id);
  const p = LB && (LB.people || []).find(x => x.person === id);
  const shared = p ? (p.total || 0) + pend : 0;
  return Math.max(shared, ld('sessions').filter(x => x.person === id).length);
}
const levelOf = id => Math.floor(workoutsDone(id) / PER_LEVEL);
function levelLine(id){
  const n = workoutsDone(id), lv = Math.floor(n / PER_LEVEL), left = PER_LEVEL - n % PER_LEVEL;
  return `Level ${lv + 1} · ${left} more workout${left > 1 ? 's' : ''} to level ${lv + 2}`;
}
function cameShort(id, e){
  const rows = ld('log').filter(x => x.person === id && x.ex === e.id && x.goal);
  if (!rows.length) return false;
  const d = rows[rows.length - 1].date;
  return rows.filter(x => x.date === d).some(x => e.kind === 'reps' ? x.reps < x.goal : x.secs === 0);
}
function grow(id, e, lv){
  if (cameShort(id, e)) lv = Math.max(0, lv - 1);
  if (!lv || e.warm) return e;
  const n = {...e};
  if (e.kind === 'reps' && e.reps && !e.load) n.reps = Math.min(Math.round(e.reps * 1.5), e.reps + lv * Math.max(1, Math.round(e.reps * 0.1)));
  if (e.kind === 'timed' && e.secs) n.secs = Math.min(Math.round(e.secs * 1.6 / 5) * 5, e.secs + 5 * lv);
  if (e.kind !== 'done' && lv >= 3) n.sets = (e.sets || 1) + (lv >= 6 ? 2 : 1);
  return n;
}
// A person's own "more" block in routines.json adds to their plan only (not to anyone who copies their days):
//   "more": {"warmup": [exercises done first every day], "add": [[extra for day 1], [day 2], ...], "extraSets": 1}
function adapt(id, list){
  const lv = levelOf(id), more = (R.people[id] || {}).more || {}, lifts = list.some(d => d.ex.some(e => e.load));
  return list.map((d, k) => {
    let ex = d.ex.concat(((more.add || [])[k] || []));
    if (more.extraSets) ex = ex.map(e => e.kind === 'done' ? e : {...e, sets: (e.sets || 1) + more.extraSets});
    ex = ex.map(e => grow(id, flatPushup(e, lifts), lv)).map(e => canLoad(e, lifts) ? {...e, load: true} : e);
    if (more.warmup) ex = more.warmup.map(e => ({...e, warm: 1})).concat(ex);
    return {...d, ex};
  });
}

// ---------- Form demos ----------
const seenKey = 'wk_seen';
function needsLearn(e){
  const d = Demos.demoFor(e); if (!d) return false;
  const seen = JSON.parse(localStorage.getItem(seenKey) || '{}'), k = pid + ':' + Demos.keyOf(d);
  return (seen[k] || 0) < 3;
}
function markSeen(e){
  const d = Demos.demoFor(e); if (!d) return;
  const seen = JSON.parse(localStorage.getItem(seenKey) || '{}'), k = pid + ':' + Demos.keyOf(d);
  seen[k] = (seen[k] || 0) + 1; localStorage.setItem(seenKey, JSON.stringify(seen));
}
// The "watch first" screen shown before the first set of a move (the first 3 times you do it).
function learn(e, again){
  clearInterval(timer); const d = Demos.demoFor(e), k = Demos.keyOf(d);
  A.innerHTML = `<div class="bar"><button class="ghost" onclick="quit()">‹ Quit</button>${again ? '' : backButton()}</div>${typeof musicBar==='function'?musicBar():''}
   <p class="mute">Watch first · ${e.name}</p>
   <div class="exgrid"><div><div class="fig learnfig"><canvas class="demo" data-demo="${k}"></canvas><div class="say"></div></div></div><div>
   <ol class="steps">${d.steps.map(x => `<li>${x}</li>`).join('')}</ol>
   <p class="oops">⚠️ ${d.oops}</p>
   ${d.hold_only ? '' : `<p class="mute">One rep takes about ${Math.max(1, Math.round(Demos.repSecs(d)))} second${Math.round(Demos.repSecs(d)) > 1 ? 's' : ''}. Go at the figure’s speed.</p>`}
   <button class="pri" onclick="${again ? 'show()' : 'markSeen(W.ex[i]);show()'}">I’m ready</button></div></div>`;
  layout(); Demos.animate(); say('Watch how to do ' + e.name.replace(/^\d+\s*/, '') + '.', 'speak');
}

// The figure (and the camera, when it's on) shown at the top of each exercise screen.
function stageHTML(e){
  const d = Demos.demoFor(e);
  if (!d) return `<div class="big">${e.emoji || '💪'}</div>`;
  return `<div class="stage${CAM.on ? ' withcam' : ''}">
    <div class="fig"><canvas class="demo" data-demo="${Demos.keyOf(d)}"></canvas><div class="say"></div><div class="count" id="pcount"></div></div>
    ${CAM.on ? `<div class="cam" id="camBox"><canvas class="bones" id="bones"></canvas><div class="count" id="ccount"></div></div>` : ''}
  </div><div class="coachmsg" id="cmsg"></div>`;
}
function coachButtons(e){
  const d = Demos.demoFor(e); if (!d) return '';
  return `<div class="tools"><button class="ghost" onclick="learn(W.ex[i],1)">❓ How to</button>
    <button class="ghost" onclick="camToggle()">${CAM.on ? '📷 Camera on' : '📷 Camera'}</button></div>`;
}
// Called by show() after it draws an exercise screen.
function coachShow(e){
  stopPace();
  // On a wide screen (Chromebook, TV) put the figure and camera on the left and the controls on the right.
  const st = A.querySelector('.stage');
  if (st) { const g = document.createElement('div'), left = document.createElement('div'), right = document.createElement('div');
    g.className = 'exgrid'; st.before(g); left.append(st);
    while (g.nextSibling) right.append(g.nextSibling);
    const h = A.querySelector('h2'); if (h) left.prepend(h);
    g.append(left, right); }
  layout(); Demos.animate();
  const d = Demos.demoFor(e);
  TR = d && d.track && TRACK[d.track] ? newTrack(d, e) : null;
  if (CAM.on) camAttach();
}
// Two columns only when the screen is wide and not too tall.
function layout(){ const wide = innerWidth >= 900 && innerWidth / innerHeight >= 1.3 && !!A.querySelector('.exgrid');
  A.classList.toggle('wide', wide); A.classList.toggle('twocol', wide); }
// A target count for moves logged with "Did it!" whose name starts with a number, like "20 jumping jacks".
const targetOf = e => e.kind === 'reps' ? +(($('r') || {}).value || e.reps) : e.kind === 'done' ? +((e.name.match(/^\d+/) || [0])[0]) : 0;

// ---------- Count with me: the figure sets the pace and counts the reps out loud ----------
let PACE = null;
function startPace(){
  unlock(); const e = W.ex[i], c = document.querySelector('.stage canvas.demo'); if (!c) return;
  const goal = targetOf(e); stopPace();
  PACE = {goal, n: 0}; c.dataset.start = performance.now();
  const b = $('pace'); if (b) { b.textContent = '⏹ Stop and log'; b.onclick = () => finishSet(PACE ? PACE.n : 0); }
  $('pcount').textContent = `0 / ${goal}`;
  c.onloop = loops => {
    if (!PACE || loops <= PACE.n) return;
    PACE.n = loops; $('pcount').textContent = `${loops} / ${goal}`;
    if (loops >= goal) { finishSet(goal); } else { tick(); say(String(loops), 'speak'); }
  };
}
function stopPace(){ PACE = null; document.querySelectorAll('canvas.demo').forEach(c => { delete c.dataset.start; c.onloop = null; }); }
let finishing = 0;
function finishSet(n){
  if (finishing) return; finishing = 1; stopPace(); if (TR) TR.off = 1;
  const r = $('r'); if (r && n) r.value = n;
  ding('win'); say(n ? 'Great set!' : 'Set done.');
  const at = W.ex[i], set = s;
  setTimeout(() => { finishing = 0; if (!onHome && W.ex[i] === at && s === set) logSet(); }, 1200);
}
function tick(){ try { if (!AC) return; tone(1200, 0, 0.08, 0.25); } catch(e) {} }

// ---------- Talking: short spoken cues, so the coach can be heard from across the room ----------
let lastSay = {t: 0, text: ''};
// The voice is off until someone taps the 🔇 Voice button (remembered on each device). Chimes and ticks still play.
const voiceOn = () => localStorage.getItem('wk_voice') === '1';
function voiceToggle(){ localStorage.setItem('wk_voice', voiceOn() ? '0' : '1');
  if (!voiceOn() && 'speechSynthesis' in window) speechSynthesis.cancel();
  document.querySelectorAll('.voicebtn').forEach(b => b.textContent = voiceLabel());
  if (voiceOn()) say('Voice on.', 'speak'); }
const voiceLabel = () => voiceOn() ? '🔊 Voice on' : '🔇 Voice off';
// The Voice button sits in the top-right corner of every screen.
(function(){ const b = document.createElement('button'); b.className = 'voicebtn'; b.type = 'button';
  b.textContent = voiceLabel(); b.onclick = voiceToggle; document.body.appendChild(b); })();
// mode: 'speak' only speaks, 'show' only shows on screen, nothing does both.
function say(text, mode){
  const quiet = mode === 'show';
  const m = $('cmsg'); if (m && mode !== 'speak') { m.textContent = text; m.classList.add('on'); clearTimeout(say.h); say.h = setTimeout(() => m.classList.remove('on'), 3500); }
  const now = Date.now(); if (text === lastSay.text && now - lastSay.t < 5000) return;
  lastSay = {t: now, text};
  if (quiet || !voiceOn() || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

// ---------- Webcam coach ----------
// The camera picture is read by MediaPipe's pose model right here in the browser.
// No video or pictures are saved or sent anywhere.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const CAM = {on: localStorage.getItem('wk_cam') === '1', stream: null, video: null, lm: null, loading: null, last: -1, raf: 0};
let TR = null;
async function camToggle(){
  CAM.on = !CAM.on; localStorage.setItem('wk_cam', CAM.on ? '1' : '0');
  if (!CAM.on) camStop(); show();
}
function camStop(){
  cancelAnimationFrame(CAM.raf); CAM.raf = 0;
  if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop());
  CAM.stream = null; if (CAM.video) CAM.video.srcObject = null;
}
function camNote(text){ const b = $('camBox'); if (!b) return; let n = b.querySelector('.camnote'); if (!n) { n = document.createElement('div'); n.className = 'camnote'; b.appendChild(n); } n.textContent = text; n.hidden = !text; }
async function camAttach(){
  const box = $('camBox'); if (!box) return;
  if (!CAM.video) { CAM.video = document.createElement('video'); CAM.video.muted = true; CAM.video.playsInline = true; CAM.video.setAttribute('playsinline', ''); }
  box.prepend(CAM.video);
  try {
    if (!CAM.stream) {
      camNote('Starting the camera…');
      CAM.stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}}, audio: false});
      CAM.video.srcObject = CAM.stream;
    }
    await CAM.video.play().catch(() => {});
    if (!CAM.lm) { camNote('Loading the coach… the first time takes a few seconds.'); await loadModel(); }
    camNote('');
    if (!CAM.raf) CAM.raf = requestAnimationFrame(camLoop);
  } catch (err) {
    console.warn('camera', err);
    camNote(err && err.name === 'NotAllowedError'
      ? 'The camera is blocked. Click the camera icon in the address bar, choose Allow, then tap Camera coach twice.'
      : 'The camera coach couldn’t start. Check the internet connection, or tap Camera coach to turn it off.');
  }
}
function loadModel(){
  return CAM.loading || (CAM.loading = (async () => {
    const v = await import(MP + '/vision_bundle.mjs');
    const files = await v.FilesetResolver.forVisionTasks(MP + '/wasm');
    const opts = d => ({baseOptions: {modelAssetPath: MODEL, delegate: d}, runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5});
    try { CAM.lm = await v.PoseLandmarker.createFromOptions(files, opts('GPU')); }
    catch (e) { CAM.lm = await v.PoseLandmarker.createFromOptions(files, opts('CPU')); }
  })().catch(e => { CAM.loading = null; throw e; }));
}
function camLoop(){
  CAM.raf = requestAnimationFrame(camLoop);
  const v = CAM.video, box = $('camBox');
  if (!box || !v || v.readyState < 2 || !CAM.lm || v.currentTime === CAM.last) return;
  CAM.last = v.currentTime;
  const res = CAM.lm.detectForVideo(v, performance.now()), L = res.landmarks && res.landmarks[0];
  drawBones(L, v.videoWidth, v.videoHeight);
  if (TR && !TR.off) trackStep(TR, L, v.videoWidth, v.videoHeight, performance.now() / 1000);
}
const BONES = [[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];
function drawBones(L, w, h){
  const c = $('bones'); if (!c) return;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.clearRect(0, 0, w, h); if (!L) return;
  x.lineWidth = Math.max(3, w / 120); x.lineCap = 'round'; x.strokeStyle = TR && TR.bad ? '#FF8A3D' : '#FFD700';
  for (const [a, b] of BONES) { if (L[a].visibility < 0.5 || L[b].visibility < 0.5) continue; x.beginPath(); x.moveTo(L[a].x * w, L[a].y * h); x.lineTo(L[b].x * w, L[b].y * h); x.stroke(); }
  x.fillStyle = '#fff'; for (const k of [0,11,12,13,14,15,16,23,24,25,26,27,28]) if (L[k].visibility >= 0.5) { x.beginPath(); x.arc(L[k].x * w, L[k].y * h, x.lineWidth, 0, 7); x.fill(); }
}

// ---------- What the camera watches for, per move ----------
// Landmarks: 0 nose, 11/12 shoulders, 13/14 elbows, 15/16 wrists, 23/24 hips, 25/26 knees, 27/28 ankles (left/right).
const SIDES = [{sh:11, el:13, wr:15, hip:23, kn:25, an:27}, {sh:12, el:14, wr:16, hip:24, kn:26, an:28}];
const pt = (L, k, w, h) => [L[k].x * w, L[k].y * h];
function angle(a, b, c){ const v1 = [a[0]-b[0], a[1]-b[1]], v2 = [c[0]-b[0], c[1]-b[1]];
  const d = (v1[0]*v2[0] + v1[1]*v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1); return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI; }
// The side of the body facing the camera best, for the joints a move needs.
function bestSide(L, need){
  let best = null, bv = 0;
  for (const S of SIDES) { const v = Math.min(...need.map(j => L[S[j]].visibility)); if (v > bv) { bv = v; best = S; } }
  return bv >= 0.5 ? best : null;
}
// How far the hips sit off the straight line from shoulders to ankles: + means sagging, - means piked up.
function hipOffLine(L, S, w, h){
  const a = pt(L, S.an, w, h), b = pt(L, S.sh, w, h), p = pt(L, S.hip, w, h);
  const len = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, cross = ((b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0])) / len;
  return (b[0] > a[0] ? 1 : -1) * cross / len;   // as a share of body length
}
// Rep moves: the value leaves "rest", must reach "deep", and comes back to rest. dir -1: value drops during the rep.
const TRACK = {
  squat:   {need:['hip','kn','an'], val:(L,S,w,h) => angle(pt(L,S.hip,w,h), pt(L,S.kn,w,h), pt(L,S.an,w,h)), dir:-1, rest:155, go:140, deep:105,
            shallow:'Sit lower, like there’s a chair behind you.'},
  lunge:   {need:['hip','kn','an'], both:true, val:(L,S,w,h) => angle(pt(L,S.hip,w,h), pt(L,S.kn,w,h), pt(L,S.an,w,h)), dir:-1, rest:155, go:140, deep:115,
            shallow:'Lower your back knee closer to the floor.'},
  pushup:  {need:['sh','el','wr','hip','an'], val:(L,S,w,h) => angle(pt(L,S.sh,w,h), pt(L,S.el,w,h), pt(L,S.wr,w,h)), dir:-1, rest:150, go:135, deep:105,
            shallow:'Lower your chest closer to the floor.', line:true},
  bridge:  {need:['sh','hip','kn'], val:(L,S,w,h) => angle(pt(L,S.sh,w,h), pt(L,S.hip,w,h), pt(L,S.kn,w,h)), dir:1, rest:135, go:145, deep:160,
            shallow:'Lift your hips higher. Squeeze your bottom!'},
  hinge:   {need:['sh','hip'], val:(L,S,w,h) => { const a = pt(L,S.hip,w,h), b = pt(L,S.sh,w,h); return Math.atan2(Math.abs(b[0]-a[0]), a[1]-b[1]) * 180 / Math.PI; },
            dir:1, rest:20, go:30, deep:45, shallow:'Push your hips back further.'},
  climber: {need:['sh','hip','kn'], alt:true, val:(L,S,w,h) => angle(pt(L,S.sh,w,h), pt(L,S.hip,w,h), pt(L,S.kn,w,h)), dir:-1, rest:140, go:125, deep:105,
            shallow:'Bring your knee closer to your chest.', fast:0.25},
  highknees:{need:['sh','hip','kn'], alt:true, val:(L,S,w,h) => angle(pt(L,S.sh,w,h), pt(L,S.hip,w,h), pt(L,S.kn,w,h)), dir:-1, rest:150, go:135, deep:110,
            shallow:'Knees up higher!', fast:0.2},
  jacks:   {special:'jacks'},
  plank:   {hold:'line'}, wallsit: {hold:'knee'},
};
function newTrack(d, e){ return {cfg: TRACK[d.track], key: d.track, rep: Demos.repSecs(d), goal: targetOf(e), n: 0, st: 'rest', ext: 0, t0: 0, seen: 0, lostAt: 0, bad: 0, side: {}}; }
function trackStep(T, L, w, h, t){
  const c = T.cfg;
  if (!L) { lost(T, t); return; }
  if (c.special === 'jacks') return jacks(T, L, w, h, t);
  if (c.hold) return hold(T, L, w, h, t);
  // Alternating moves (one knee then the other) watch each side on its own.
  const sides = c.alt || c.both ? SIDES.filter(S => Math.min(...c.need.map(j => L[S[j]].visibility)) >= 0.5) : [bestSide(L, c.need)].filter(Boolean);
  if (!sides.length) { lost(T, t); return; }
  T.lostAt = 0;
  if (c.both && sides.length === 2) {
    // Lunges: the front leg bends most.
    const v = Math.min(...sides.map(S => c.val(L, S, w, h))); repStep(T, T, v, t, L, sides[0], w, h); return;
  }
  for (const S of sides) { const st = c.alt ? (T.side[S.hip] = T.side[S.hip] || {st:'rest', ext:0, t0:0}) : T; repStep(T, st, c.val(L, S, w, h), t, L, S, w, h); }
}
function repStep(T, st, v, t, L, S, w, h){
  const c = T.cfg, past = (x, lim) => c.dir < 0 ? x < lim : x > lim, before = (x, lim) => c.dir < 0 ? x > lim : x < lim;
  st.v = st.v == null ? v : st.v * 0.5 + v * 0.5; v = st.v;   // smooth out camera jitter
  if (c.line && T.st !== 'off') { const off = hipOffLine(L, S, w, h); T.bad = Math.abs(off) > 0.08;
    if (off > 0.08) warn(T, 'Lift your hips a little. Straight like a board.'); else if (off < -0.1) warn(T, 'Lower your bottom a little. Straight like a board.'); }
  if (st.st === 'rest' && past(v, c.go)) { st.st = 'move'; st.t0 = t; st.ext = v; }
  else if (st.st === 'move') {
    st.ext = c.dir < 0 ? Math.min(st.ext, v) : Math.max(st.ext, v);
    if (before(v, c.rest)) {
      st.st = 'rest'; const dur = t - st.t0; const reached = c.dir < 0 ? st.ext <= c.deep : st.ext >= c.deep;
      // A rep is "too fast" when the move down and back up takes under a third of the figure's whole rep.
      const perSide = c.alt || c.both ? 2 : 1, minDur = T.rep / perSide * (c.fast || 0.3);
      if (!reached) warn(T, c.shallow);
      else if (dur < minDur) warn(T, 'Too fast! That one doesn’t count. Go at the figure’s speed.');
      else countRep(T);
    }
  }
}
function countRep(T){
  T.n++; const el = $('ccount'); if (el) el.textContent = T.goal ? `${T.n} / ${T.goal}` : String(T.n);
  if (T.goal && T.n >= T.goal) finishSet(T.goal);
  else { tick(); if (!('speechSynthesis' in window) || !speechSynthesis.speaking) say(String(T.n), 'speak'); }
}
function warn(T, text){ const t = Date.now(); if (T.lastWarn && t - T.lastWarn < 3000) return; T.lastWarn = t; say(text); }
function lost(T, t){
  if (!T.lostAt) T.lostAt = t;
  if (t - T.lostAt > 1.5) { warn(T, 'Step back so I can see your whole body, head to feet.'); T.lostAt = t; }
}
function jacks(T, L, w, h, t){
  const ok = [11,12,15,16,27,28].every(k => L[k].visibility >= 0.5); if (!ok) return lost(T, t); T.lostAt = 0;
  const shW = Math.abs(L[11].x - L[12].x) * w || 1, feet = Math.abs(L[27].x - L[28].x) * w;
  const handsUp = L[15].y < L[0].y && L[16].y < L[0].y, handsDown = L[15].y > L[11].y && L[16].y > L[12].y;
  if (T.st === 'rest' && feet > 1.4 * shW) { T.st = 'open'; T.up = handsUp; }
  else if (T.st === 'open') { T.up = T.up || handsUp;
    if (feet < 1.0 * shW && handsDown) { T.st = 'rest'; if (T.up) countRep(T); else warn(T, 'Arms all the way up over your head!'); } }
}
function hold(T, L, w, h, t){
  const c = T.cfg;
  if (c.hold === 'line') { const S = bestSide(L, ['sh','hip','an']); if (!S) return lost(T, t); T.lostAt = 0;
    const off = hipOffLine(L, S, w, h); T.bad = Math.abs(off) > 0.07;
    if (off > 0.07) warn(T, 'Hips up a little. Straight like a board.'); else if (off < -0.1) warn(T, 'Lower your bottom a little.');
    else if (t - (T.good || 0) > 12) { T.good = t; say('Great form. Keep holding!'); }
  } else { const S = bestSide(L, ['hip','kn','an']); if (!S) return lost(T, t); T.lostAt = 0;
    const k = angle(pt(L,S.hip,w,h), pt(L,S.kn,w,h), pt(L,S.an,w,h)); T.bad = k > 120;
    if (k > 120) warn(T, 'Slide a little lower, like sitting in a chair.');
    else if (t - (T.good || 0) > 12) { T.good = t; say('Great. Keep holding!'); }
  }
}
