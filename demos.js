// Form demos: a moving stick figure for each exercise, drawn in code (no video files).
// The figure moves at the speed each rep should take, so it doubles as the pace to follow.
// Each demo is a loop of poses. A pose places the hip, tilts the torso, and puts each
// hand and foot either at a spot (the elbow or knee is worked out) or at fixed angles.
// Angles are in degrees on screen: 0 points right, 90 straight down, -90 straight up.
// The drawing box is 100 x 100 and the floor is at y = 93. Side views face right.
(function(){
const R = Math.PI/180, dir = a => [Math.cos(a*R), Math.sin(a*R)];
const add = (p, v, k) => [p[0]+v[0]*k, p[1]+v[1]*k];
const LEN = {torso:28, head:10.5, ua:14, fa:13, th:20, sh:20, foot:6};

// Two-joint reach: from base toward target with segment lengths l1, l2.
// bend +1 puts the middle joint on the clockwise side (knees forward when the leg points down).
function reach(base, target, l1, l2, bend){
  const dx = target[0]-base[0], dy = target[1]-base[1];
  let d = Math.hypot(dx, dy); const a = Math.atan2(dy, dx);
  d = Math.min(Math.max(d, Math.abs(l1-l2)+0.01), l1+l2-0.01);
  const A = Math.acos((l1*l1 + d*d - l2*l2)/(2*l1*d));
  const mid = [base[0]+l1*Math.cos(a-bend*A), base[1]+l1*Math.sin(a-bend*A)];
  return [mid, [base[0]+d*Math.cos(a), base[1]+d*Math.sin(a)]];
}
function limb(base, spec, l1, l2, bend){
  if (spec.t) return reach(base, spec.t, l1, l2, spec.b ?? bend);
  const m = add(base, dir(spec.a[0]), l1); return [m, add(m, dir(spec.a[1]), l2)];
}
// Work out every joint for one pose.
function joints(p){
  const hip = p.hip, sh = add(hip, dir(p.torso), LEN.torso), side = dir(p.torso + 90);
  const hw = p.hw || 0, sw = p.sw || 0;
  const hipN = add(hip, side, -hw), hipF = add(hip, side, hw), shN = add(sh, side, -sw), shF = add(sh, side, sw);
  const head = add(sh, dir(p.torso + (p.tilt || 0)), LEN.head);
  const [kN, aN] = limb(hipN, p.lN, LEN.th, LEN.sh, p.kb ?? 1), [kF, aF] = limb(hipF, p.lF, LEN.th, LEN.sh, p.kb ?? 1);
  const [eN, wN] = limb(shN, p.aN, LEN.ua, LEN.fa, p.eb ?? -1), [eF, wF] = limb(shF, p.aF, LEN.ua, LEN.fa, p.eb ?? -1);
  return {hip, hipN, hipF, sh, shN, shF, head, kN, aN, kF, aF, eN, wN, eF, wF};
}
// Blend two poses: numbers and lists of numbers are mixed, everything else is taken from the first.
function mix(a, b, f){
  if (typeof a === 'number') return a + ((b ?? a) - a)*f;
  if (Array.isArray(a)) return a.map((x, k) => mix(x, b[k], f));
  if (a && typeof a === 'object'){
    if (b && Object.keys(a).join() !== Object.keys(b).join()) return f < 0.5 ? a : b;   // different kinds of limb: no blend
    const o = {}; for (const k in a) o[k] = mix(a[k], b ? b[k] : a[k], f); return o; }
  return a;
}
const ease = f => f*f*(3-2*f);

// ---- Poses used by several demos
const STAND = {hip:[50,52], torso:-90, lN:{t:[52,92]}, lF:{t:[48,92]}, aN:{a:[95,88]}, aF:{a:[88,92]}};
const SQUAT = {hip:[36,70], torso:-60, tilt:15, lN:{t:[54,92]}, lF:{t:[50,92]}, aN:{a:[-5,-5]}, aF:{a:[0,0]}};
const PUSH_UP = {hip:[53.1,75], torso:-22, tilt:10, lN:{t:[16,91]}, lF:{t:[16,91]}, aN:{t:[79,93]}, aF:{t:[77,93]}};
const PUSH_DN = {hip:[55.8,86.7], torso:-6, tilt:10, lN:{t:[16,91]}, lF:{t:[16,91]}, aN:{t:[79,93]}, aF:{t:[77,93]}};
const FRONT = {hip:[50,52], torso:-90, hw:4, sw:8, kb:-1, lN:{t:[45,92]}, lF:{t:[55,92]}, aN:{a:[98,95]}, aF:{a:[82,85]}};
const HINGE = {hip:[40,55], torso:-32, tilt:35, lN:{t:[52,92]}, lF:{t:[50,92]}, aN:{a:[90,90]}, aF:{a:[92,90]}};
const o = (base, more) => Object.assign({}, base, more);

// kf: poses in order (the loop returns to the first). t: seconds to move to the next pose.
// say: label shown while moving away from that pose. steps: how to do it. oops: the common mistake.
// track: what the webcam coach watches for (see coach.js). view: 'side' or 'front' (how to face the camera).
const D = {
 squat: {kf:[STAND, SQUAT], t:[2, 1.2], say:['Down slowly…','Push up!'], hold:[0.4, 0.3], track:'squat', view:'side',
   steps:['Feet shoulder-width apart, toes pointing forward.','Sit back like there’s a chair behind you. Count 2 on the way down.','Chest up, knees follow your toes, then stand up tall.'],
   oops:'Don’t bounce or rush. Thighs should get close to flat at the bottom.'},
 wallsit: {kf:[o(SQUAT,{hip:[33,70],torso:-90,tilt:0,aN:{t:[48,69]},aF:{t:[46,69]}}), o(SQUAT,{hip:[33,69],torso:-90,tilt:0,aN:{t:[48,68]},aF:{t:[46,68]}})],
   t:[1.5,1.5], say:['Hold it…','Breathe…'], props:{wall:29}, track:'wallsit', view:'side', hold_only:1,
   steps:['Back flat against the wall.','Slide down until your knees are bent like a chair.','Knees over your ankles. Hold and breathe.'],
   oops:'Don’t sit too high. Thighs should be close to flat.'},
 pushup: {kf:[PUSH_UP, PUSH_DN], t:[2, 1.2], say:['Lower slowly…','Push!'], hold:[0.3,0.2], track:'pushup', view:'side',
   steps:['Hands under your shoulders, body straight like a board.','Lower your chest slowly, counting 2. Elbows point back, not out.','Push the floor away. Knees down is fine!'],
   oops:'Don’t let your hips sag or stick up. Head, hips and heels in one line.'},
 plank: {kf:[{hip:[55.1,82.8],torso:-12,tilt:12,lN:{t:[16,91]},lF:{t:[16,91]},aN:{t:[94,93]},aF:{t:[92,93]}},
             {hip:[55.1,82.3],torso:-12.5,tilt:12,lN:{t:[16,91]},lF:{t:[16,91]},aN:{t:[94,93]},aF:{t:[92,93]}}],
   t:[1.5,1.5], say:['Hold it…','Breathe…'], track:'plank', view:'side', hold_only:1,
   steps:['Elbows under your shoulders, toes on the floor.','Squeeze your tummy and bottom.','Straight like a board from head to heels. Breathe!'],
   oops:'Don’t let your hips drop toward the floor.'},
 sideplank: {kf:[{hip:[54.8,81.3],torso:-14,hw:0,sw:0,lN:{t:[16,91]},lF:{t:[16,91]},aN:{t:[84,93]},aF:{a:[-92,-90]},eb:1},
                 {hip:[54.8,80.3],torso:-15,hw:0,sw:0,lN:{t:[16,91]},lF:{t:[16,91]},aN:{t:[84,93]},aF:{a:[-90,-90]},eb:1}],
   t:[1.5,1.5], say:['Hips up…','Breathe…'], track:'plank', view:'front', hold_only:1,
   steps:['Lie on your side, elbow under your shoulder.','Lift your hips so your body is a straight line.','Hold, then switch sides.'],
   oops:'Don’t let your hips sink down.'},
 lunge: {kf:[STAND, o(STAND,{lN:{t:[64,82]}}), o(STAND,{hip:[50,72],lN:{t:[70,92]},lF:{t:[30,90]}}),
             o(STAND,{lN:{t:[64,82]}}), STAND, o(STAND,{lF:{t:[64,82]}}), o(STAND,{hip:[50,72],lF:{t:[70,92]},lN:{t:[30,90]}}), o(STAND,{lF:{t:[64,82]}})],
   t:[0.5,0.5,1.5,0.6,0.5,0.5,1.5,0.6], say:['Big step…','Down slowly…','Push back…','','Other leg…','Down slowly…','Push back…',''], track:'lunge', view:'side',
   steps:['Take a big step forward.','Lower your back knee slowly toward the floor.','Push through your front foot to step back. Switch legs.'],
   oops:'Don’t let your front knee wobble in or go way past your toes.'},
 superman: {kf:[{hip:[44,88],torso:0,tilt:0,lN:{t:[6,90]},lF:{t:[6,91]},aN:{a:[0,0]},aF:{a:[2,0]}},
                {hip:[44,88],torso:-12,tilt:0,lN:{t:[7,81]},lF:{t:[7,82]},aN:{a:[-15,-15]},aF:{a:[-13,-15]}}],
   t:[1, 1.2], say:['Lift…','Lower slowly…'], hold:[0.2, 1.5], view:'side',
   steps:['Lie on your tummy, arms out in front.','Lift your arms, chest and legs together.','Hold for a second like you’re flying, then lower slowly.'],
   oops:'Look at the floor, not up, so your neck stays long.'},
 bear: {kf:[{hip:[40,66],torso:0,tilt:20,lN:{t:[36,91]},lF:{t:[38,91]},aN:{t:[70,92]},aF:{t:[68,92]}},
            {hip:[42,66],torso:0,tilt:20,lN:{t:[36,91]},lF:{t:[44,86]},aN:{t:[77,87]},aF:{t:[68,92]}},
            {hip:[44,66],torso:0,tilt:20,lN:{t:[36,91]},lF:{t:[46,91]},aN:{t:[77,92]},aF:{t:[68,92]}},
            {hip:[46,66],torso:0,tilt:20,lN:{t:[44,86]},lF:{t:[46,91]},aN:{t:[77,92]},aF:{t:[78,87]}}],
   t:[0.4,0.4,0.4,0.4], say:['','','',''], view:'side',
   steps:['Hands and feet on the floor, knees just off the ground.','Back flat like a table.','Move one hand and the opposite foot together, slowly.'],
   oops:'Keep your bottom down, not up in the air.'},
 squatjump: {kf:[STAND, SQUAT, o(STAND,{hip:[50,46],lN:{t:[52,85]},lF:{t:[48,85]},aN:{a:[-100,-100]},aF:{a:[-95,-95]}}), SQUAT],
   t:[1.5, 0.35, 0.4, 0.9], say:['Squat down…','Jump!','Land soft…','Stand up'], hold:[0.4,0,0,0.3], track:'squat', view:'side',
   steps:['Squat down like a regular squat.','Jump straight up, arms up high.','Land softly on bent knees, quiet like a cat.'],
   oops:'Don’t land with straight legs. Bend your knees to land quietly.'},
 climber: {kf:[PUSH_UP, o(PUSH_UP,{lN:{t:[54,86]}}), PUSH_UP, o(PUSH_UP,{lF:{t:[54,86]}})], t:[0.5,0.5,0.5,0.5], say:['One knee in','Back','Other knee','Back'],
   track:'climber', view:'side',
   steps:['Start in a high plank, hands under shoulders.','Bring one knee toward your chest, then put it back.','Switch legs. Smooth and steady, hips stay low.'],
   oops:'Don’t pop your bottom up in the air.'},
 hollow: {kf:[{hip:[60,90],torso:-168,tilt:0,lN:{t:[98,80]},lF:{t:[98,81]},aN:{a:[-172,-172]},aF:{a:[-170,-172]}},
              {hip:[60,90],torso:-167,tilt:0,lN:{t:[98,79]},lF:{t:[98,80]},aN:{a:[-171,-171]},aF:{a:[-169,-171]}}],
   t:[1.5,1.5], say:['Hold it…','Breathe…'], view:'side', hold_only:1,
   steps:['Lie on your back, arms by your ears.','Lift your shoulders and legs a little off the floor.','Press your lower back into the floor and hold, like a banana.'],
   oops:'If your back arches up, lift your legs higher or bend your knees.'},
 jacks: {kf:[FRONT, o(FRONT,{hip:[50,50],lN:{t:[33,92]},lF:{t:[67,92]},aN:{a:[-125,-108]},aF:{a:[-55,-72]}})], t:[0.45,0.45], say:['Out','In'],
   track:'jacks', view:'front',
   steps:['Start with feet together, arms down.','Jump your feet out and swing your arms all the way up.','Jump back in. Land on your toes, nice and light.'],
   oops:'Arms go all the way up, not just halfway.'},
 highknees: {kf:[STAND, o(STAND,{lN:{t:[57,72]},aN:{a:[60,-40]},aF:{a:[120,100]}}), STAND, o(STAND,{lF:{t:[57,72]},aF:{a:[60,-40]},aN:{a:[120,100]}})],
   t:[0.3,0.3,0.3,0.3], say:['','','',''], track:'highknees', view:'side',
   steps:['Stand tall.','Drive one knee up to hip height, then the other.','Pump your arms and stay light on your toes.'],
   oops:'Knees up high, not little steps.'},
 bridge: {kf:[{hip:[48,89],torso:180,tilt:0,lN:{t:[68,92]},lF:{t:[66,92]},aN:{a:[0,0]},aF:{a:[2,0]}},
              {hip:[48,75],torso:152,tilt:0,lN:{t:[68,92]},lF:{t:[66,92]},aN:{a:[2,0]},aF:{a:[4,0]}}],
   t:[1, 2], say:['Lift…','Lower slowly…'], hold:[0.2, 1], track:'bridge', view:'side',
   steps:['Lie on your back, knees bent, feet flat.','Squeeze your bottom and lift your hips up.','Hold a second at the top, then lower slowly.'],
   oops:'Push through your heels, and don’t arch your back.'},
 hang: {kf:[o(FRONT,{hip:[50,57],lN:{a:[95,92]},lF:{a:[85,88]},aN:{t:[40,5]},aF:{t:[60,5]},eb:1}),
            o(FRONT,{hip:[51,57],lN:{a:[94,91]},lF:{a:[84,87]},aN:{t:[40,5]},aF:{t:[60,5]},eb:1})],
   t:[1.5,1.5], say:['Hang on…','Breathe…'], props:{bar:4, nofloor:1}, view:'front', hold_only:1,
   steps:['Grab the bar with both hands. Get a boost or use a step.','Pull your shoulders down, away from your ears.','Hang still and breathe. Drop down gently.'],
   oops:'Don’t swing or let your shoulders hunch up by your ears.'},
 hinge: {kf:[STAND, HINGE], t:[2, 1.2], say:['Hips back…','Stand tall!'], hold:[0.3, 0.3], props:{db:1}, track:'hinge', view:'side',
   steps:['Stand tall, weight in your hands, knees soft.','Push your hips back like closing a car door with your bottom.','Back flat, then squeeze your bottom to stand up.'],
   oops:'Don’t round your back. Keep your neck in line with your back.'},
 row: {kf:[o(HINGE,{aF:{t:[62,62]}}), o(HINGE,{aF:{t:[62,62]},aN:{a:[150,80]}})], t:[1, 2], say:['Pull…','Lower slowly…'], hold:[0.2,0.4], props:{db:1}, view:'side',
   steps:['Hinge forward with a flat back, one hand on the bench.','Pull the weight up to your hip, elbow going back.','Lower it slowly.'],
   oops:'Don’t twist or jerk the weight. Keep your neck long.'},
 ohp: {kf:[o(STAND,{aN:{a:[110,-80]},aF:{a:[108,-80]}}), o(STAND,{aN:{a:[-88,-90]},aF:{a:[-90,-90]}})], t:[1, 2], say:['Press up!','Lower slowly…'], hold:[0.3,0.3], props:{db:1}, view:'side',
   steps:['Weights at your shoulders, ribs down, squeeze your bottom.','Press straight up overhead.','Lower slowly back to your shoulders.'],
   oops:'Don’t lean back. Stand tall with your tummy tight.'},
 bench: {kf:[{hip:[46,68],torso:180,tilt:0,lN:{t:[66,92]},lF:{t:[64,92]},aN:{a:[-90,-90]},aF:{a:[-92,-90]}},
             {hip:[46,68],torso:180,tilt:0,lN:{t:[66,92]},lF:{t:[64,92]},aN:{a:[70,-90]},aF:{a:[72,-90]}}],
   t:[2, 1], say:['Lower slowly…','Press!'], hold:[0.3,0.3], props:{db:1, bench:[8,70,56]}, view:'side',
   steps:['Lie on the bench, feet flat on the floor.','Lower the weights slowly to your chest.','Press them back up.'],
   oops:'Don’t bounce the weights or lift your bottom off the bench.'},
};
D.crab = {kf:[{hip:[52,78],torso:-150,tilt:45,lN:{t:[74,92]},lF:{t:[72,92]},aN:{t:[22,92]},aF:{t:[24,92]}},
               {hip:[54,77],torso:-149,tilt:45,lN:{t:[82,86]},lF:{t:[72,92]},aN:{t:[22,92]},aF:{t:[30,87]}},
               {hip:[56,78],torso:-150,tilt:45,lN:{t:[82,92]},lF:{t:[72,92]},aN:{t:[22,92]},aF:{t:[30,92]}},
               {hip:[58,77],torso:-149,tilt:45,lN:{t:[82,92]},lF:{t:[80,86]},aN:{t:[30,87]},aF:{t:[30,92]}}],
  t:[0.45,0.45,0.45,0.45], say:['','','',''], view:'side',
  steps:['Sit down, hands on the floor behind you, fingers pointing toward your feet.','Lift your bottom up off the floor.','Walk with your hands and feet, keeping your bottom up like a table.'],
  oops:'Don’t let your bottom drag on the floor.'};
D.bicycle = {kf:[{hip:[55,90],torso:-165,tilt:-20,lN:{a:[-60,20]},lF:{a:[-8,-8]},aN:{t:[18,76]},aF:{t:[20,76]}},
                 {hip:[55,90],torso:-158,tilt:-20,lN:{a:[-8,-8]},lF:{a:[-60,20]},aN:{t:[18,74]},aF:{t:[20,74]}}],
  t:[0.9,0.9], say:['Twist…','Other side…'], hold:[0.2,0.2], view:'side',
  steps:['Lie on your back, hands lightly behind your head.','Bring one knee in while the other leg stretches out.','Switch legs slowly, like pedaling a bike. Twist your shoulder toward the bent knee.'],
  oops:'Don’t pull on your head. Keep your lower back pressed to the floor.'};
// The recumbent exercise bike: sitting back in the seat, feet going round the pedals.
const PEDAL = [68,72], pedalAt = k => { const a = k*45*R; return {t:[PEDAL[0]+6*Math.cos(a), PEDAL[1]+6*Math.sin(a)]}; };
D.bike = {kf:[0,1,2,3,4,5,6,7].map(k => ({hip:[36,66],torso:-106,tilt:12,lN:pedalAt(k),lF:pedalAt(k+4),aN:{t:[52,50]},aF:{t:[53,49]},eb:-1})),
  t:Array(8).fill(0.125), say:Array(8).fill('Steady pace…'), even:1, props:{bike:PEDAL}, view:'side', hold_only:1,
  steps:['Slide the seat so your knee stays a little bent when the pedal is farthest away.','Sit back with your back against the seat, feet strapped in the pedals.','Pedal smoothly. Start easy, then turn the resistance up a little at a time.'],
  oops:'Don’t lock your knees straight or slide forward off the backrest.'};
D.bbrow = {...D.row, kf:[HINGE, o(HINGE,{aN:{a:[150,80]},aF:{a:[152,82]}})],
  steps:['Stand over the bar, hinge forward with a flat back.','Pull the bar to your belly button, elbows going back.','Lower it slowly.']};
D.pushslow = {...D.pushup, t:[3,1.2], say:['Down… 3 seconds…','Push!']};
// Knee push-up: the knees stay put and the body tips as one straight line.
D.pushknee = {...D.pushup, kf:[{hip:[55.5,80.4],torso:-28.7,tilt:10,lN:{a:[151.3,200]},lF:{a:[151.3,204]},aN:{t:[82,93]},aF:{t:[80,93]}},
                               {hip:[57.8,87.5],torso:-7.2,tilt:10,lN:{a:[172.8,200]},lF:{a:[172.8,204]},aN:{t:[82,93]},aF:{t:[80,93]}}],
  track:'', steps:['Hands under your shoulders, knees on the floor.','Make a straight line from your head to your knees.','Lower your chest slowly, counting 2, then push the floor away.'],
  oops:'Don’t bend at the hips. Your bottom stays in line with your back.'};
D.splitsquat = {...D.lunge, kf:[o(STAND,{lN:{t:[66,92]},lF:{t:[32,90]}}), o(STAND,{hip:[50,72],lN:{t:[66,92]},lF:{t:[32,90]}})],
  t:[2,1.2], say:['Down slowly…','Push up!'], hold:[0.3,0.3]};

// Pull-up steps, seen from the front under the bar. b: which way each elbow and knee bends, so both sides bend outward.
const HANG = o(FRONT,{hip:[50,59.6],lN:{a:[95,92]},lF:{a:[85,88]},aN:{t:[38,5],b:1},aF:{t:[62,5],b:-1}}), UP = o(HANG,{hip:[50,44]});
D.hangfeet = {...D.hang, kf:[o(HANG,{lN:{t:[43,92],b:-1},lF:{t:[57,92],b:1}}), o(HANG,{hip:[50,60],lN:{t:[43,92],b:-1},lF:{t:[57,92],b:1}})], props:{bar:4},
  steps:['Hold the bar, hands a bit wider than your shoulders.','Keep your feet on the floor or a bench and bend your knees until your arms are straight.','Pull your shoulders down, away from your ears, and breathe.'],
  oops:'Use your legs as much as you need. It should never feel like a strain on your neck.'};
D.hangshrug = {kf:[HANG, o(HANG,{hip:[50,57.6]})], t:[1,1.2], say:['Shoulders down…','Let go slowly…'], hold:[0.3,0.9], props:D.hang.props, view:'front',
  steps:['Hang with straight arms. Use a step to get up there.','Without bending your elbows, pull your shoulders down so your body lifts an inch or two.','Hold a second, then let go slowly.'],
  oops:'Don’t bend your elbows or swing. It’s a small move.'};
D.pullup = {kf:[HANG, UP], t:[1.2,2.2], say:['Pull up!','Lower slowly…'], hold:[0.4,0.3], props:D.hang.props, view:'front',
  steps:['Start from a hang, shoulders pulled down.','Pull your elbows down to your sides until your chest is near the bar.','Lower slowly until your arms are straight.'],
  oops:'Don’t swing or crane your neck to get your chin over the bar.'};
D.pullslow = {...D.pullup, kf:[UP, HANG], t:[5,0.8], say:['Down… 5 seconds…','Step back up'], hold:[0.4,0.3],
  steps:['Step up from a bench so you start at the top, chest near the bar.','Take your feet off and lower for 5 slow seconds.','Step back up for the next one.'],
  oops:'Don’t drop at the end. Stay in control until your arms are straight.'};
D.pullfeet = {...D.pullup, kf:[o(HANG,{lN:{t:[43,80],b:-1},lF:{t:[57,80],b:1}}), o(UP,{lN:{t:[43,80],b:-1},lF:{t:[57,80],b:1}})], props:{bar:4, bench:[30,79,70]},
  steps:['Set a bench under the bar and keep your feet on it.','Pull your elbows down to your sides, and push with your legs as much as you need.','Lower slowly until your arms are straight.'],
  oops:'Let your arms do as much as they can. Look straight ahead.'};
D.invrow = {kf:[{hip:[48.4,84.4],torso:-172,tilt:0,lN:{t:[88,90]},lF:{t:[88,90]},aN:{t:[22,54]},aF:{t:[22,54]},eb:-1},
                {hip:[50.9,75],torso:-158,tilt:0,lN:{t:[88,90]},lF:{t:[88,90]},aN:{t:[22,54]},aF:{t:[22,54]},eb:-1}],
  t:[1,2], say:['Pull…','Lower slowly…'], hold:[0.3,0.3], props:{rack:[22,54]}, view:'side',
  steps:['Lock the bar in the rack at waist height and lie under it.','Hold the bar, body straight from your head to your heels.','Pull your chest to the bar, then lower slowly.'],
  oops:'Don’t let your hips sag. Keep your head in line with your body.'};

// Moves that take turns in the kids' plans (variety.js).
const LUNGE_LOW = o(STAND,{hip:[50,72],lN:{t:[70,92]},lF:{t:[30,90]}});
D.squatreach = {...D.squat, kf:[o(STAND,{aN:{a:[-88,-90]},aF:{a:[-92,-90]}}), SQUAT], say:['Down slowly…','Up and reach!'],
  steps:['Stand tall and reach for the ceiling.','Sit back into a slow squat, arms out in front.','Stand up tall and reach high again.']};
D.widesquat = {...D.squat, view:'front', track:'', kf:[o(FRONT,{lN:{t:[32,92],b:-1},lF:{t:[68,92],b:1},hip:[50,56]}), o(FRONT,{lN:{t:[32,92],b:-1},lF:{t:[68,92],b:1},hip:[50,72]})],
  steps:['Feet wide, toes pointing out a little.','Sit straight down slowly. Knees go the same way as your toes.','Push the floor away and stand tall.'],
  oops:'Don’t let your knees cave in toward each other.'};
D.goblet = {...D.squat, props:{db:1}, kf:[o(STAND,{aN:{a:[70,-60]},aF:{a:[70,-60]}}), o(SQUAT,{aN:{a:[80,-50]},aF:{a:[80,-50]}})],
  steps:['Hug the weight to your chest with both hands.','Sit back like into a chair. Count 2 on the way down.','Chest tall, then push the floor away and stand up.']};
const BACK = o(STAND,{hip:[42,72],lN:{t:[54,92]},lF:{t:[22,90]}});
D.backlunge = {...D.lunge, kf:[STAND, BACK, STAND, o(BACK,{lN:BACK.lF,lF:BACK.lN})],
  t:[1.5,0.9,1.5,0.9], say:['Step back…','Up!','Other leg…','Up!'], hold:[0.3,0.3,0.3,0.3],
  steps:['Stand tall.','Step one foot back and lower your knee slowly toward the floor.','Push through your front foot to stand up. Switch legs.'],
  oops:'Keep your chest tall. Don’t bang your knee on the floor.'};
D.sidelunge = {kf:[FRONT, o(FRONT,{hip:[36,66],lN:{t:[28,92],b:-1},lF:{t:[70,92],b:1}}), FRONT, o(FRONT,{hip:[64,66],lN:{t:[30,92],b:-1},lF:{t:[72,92],b:1}})],
  t:[1.3,0.9,1.3,0.9], say:['Step to the side…','Push back','Other side…','Push back'], hold:[0.2,0.3,0.2,0.3], view:'front',
  steps:['Stand tall, feet together.','Take a big step to the side and bend that knee. The other leg stays straight.','Push back to the middle, then go the other way.'],
  oops:'Keep both feet flat and your chest up.'};
D.lungehold = {...D.lunge, kf:[LUNGE_LOW, o(LUNGE_LOW,{hip:[50,71.4]})], t:[1.5,1.5], say:['Hold it…','Breathe…'], track:'', hold_only:1,
  steps:['Take a big step forward.','Lower your back knee until it’s just off the floor.','Freeze there, chest tall, and breathe.']};
D.chairhold = {...D.wallsit, kf:[SQUAT, o(SQUAT,{hip:[36,69.4]})], props:{}, track:'',
  steps:['Feet shoulder-width apart, arms out in front.','Sit back like there’s a chair behind you.','Hold it there and breathe.'], oops:'Heels stay on the floor. Chest up.'};
D.skater = {kf:[o(FRONT,{hip:[34,56],lN:{t:[32,92]},lF:{t:[52,84]},aN:{a:[130,110]},aF:{a:[40,60]}}), o(FRONT,{hip:[50,50],lN:{t:[40,86]},lF:{t:[60,86]},aN:{a:[120,110]},aF:{a:[60,70]}}),
                o(FRONT,{hip:[66,56],lN:{t:[48,84]},lF:{t:[68,92]},aN:{a:[140,120]},aF:{a:[50,70]}}), o(FRONT,{hip:[50,50],lN:{t:[40,86]},lF:{t:[60,86]},aN:{a:[120,110]},aF:{a:[60,70]}})],
  t:[0.35,0.35,0.35,0.35], say:['Hop!','','Hop!',''], hold:[0.8,0,0.8,0], view:'front',
  steps:['Stand on one foot, knee a little bent.','Hop sideways and land on the other foot.','Hold your balance for a second, then hop back.'],
  oops:'Land soft and quiet. Don’t rush to the next hop.'};
D.shouldertap = {...D.pushup, kf:[PUSH_UP, o(PUSH_UP,{aN:{t:[73,68]}}), PUSH_UP, o(PUSH_UP,{aF:{t:[73,68]}})], t:[0.6,0.6,0.6,0.6], say:['Tap…','Down','Other hand…','Down'], hold:[0.2,0.3,0.2,0.3], track:'',
  steps:['Start in a high plank, hands under your shoulders.','Lift one hand and tap your other shoulder.','Put it down, then switch. Hips stay still.'], oops:'Don’t rock side to side. Feet a bit wider helps.'};
D.bearhold = {...D.bear, kf:[{hip:[42,68],torso:0,tilt:20,lN:{t:[36,91]},lF:{t:[38,91]},aN:{t:[70,92]},aF:{t:[68,92]}}, {hip:[42,67.4],torso:0,tilt:20,lN:{t:[36,91]},lF:{t:[38,91]},aN:{t:[70,92]},aF:{t:[68,92]}}],
  t:[1.5,1.5], say:['Hold it…','Breathe…'], hold_only:1, steps:['Hands under your shoulders, knees under your hips.','Lift your knees just off the floor.','Back flat like a table. Hold and breathe.']};
const KNEEL = {hip:[40,73],torso:-10,tilt:12,lN:{a:[90,180]},lF:{a:[90,180]},aN:{t:[68,93]},aF:{t:[67,93]}};
D.birddog = {kf:[KNEEL, o(KNEEL,{lF:{a:[178,178]},aN:{a:[-8,-8]}}), KNEEL, o(KNEEL,{lN:{a:[178,178]},aF:{a:[-8,-8]}})], t:[1,1,1,1], say:['Reach long…','Back','Other side…','Back'], hold:[0.2,1,0.2,1], view:'side',
  steps:['Start on your hands and knees.','Reach one arm forward and the opposite leg back.','Hold a second, then switch sides.'], oops:'Don’t twist. Your back stays flat like a table.'};
D.swimmer = {...D.superman, kf:[o(D.superman.kf[1],{aN:{a:[-22,-22]},aF:{a:[-6,-6]},lN:{t:[7,86]},lF:{t:[7,78]}}), o(D.superman.kf[1],{aN:{a:[-6,-6]},aF:{a:[-22,-22]},lN:{t:[7,78]},lF:{t:[7,86]}})],
  t:[0.6,0.6], say:['Swim…','Swim…'], hold:[0,0], hold_only:1, steps:['Lie on your tummy, arms out in front.','Lift your arms, chest and legs a little.','Flutter your arms and legs slowly, like swimming.']};
const DEADBUG = {hip:[56,89],torso:180,tilt:0,lN:{a:[-88,0]},lF:{a:[-92,0]},aN:{a:[-90,-90]},aF:{a:[-88,-90]}};
D.deadbug = {kf:[DEADBUG, o(DEADBUG,{lF:{a:[-12,-8]},aN:{a:[-168,-172]}}), DEADBUG, o(DEADBUG,{lN:{a:[-12,-8]},aF:{a:[-168,-172]}})], t:[1.5,1,1.5,1], say:['Reach slowly…','Back','Other side…','Back'], hold:[0.2,0.4,0.2,0.4], view:'side',
  steps:['Lie on your back, arms up, knees bent over your hips.','Slowly reach one arm back and the opposite leg out.','Bring them back, then switch sides.'], oops:'Keep your lower back pressed into the floor.'};
D.boat = {kf:[{hip:[46,88],torso:-118,tilt:8,lN:{a:[-38,-8]},lF:{a:[-36,-8]},aN:{a:[-5,-5]},aF:{a:[-3,-3]}}, {hip:[46,88],torso:-117,tilt:8,lN:{a:[-39,-9]},lF:{a:[-37,-9]},aN:{a:[-6,-6]},aF:{a:[-4,-4]}}],
  t:[1.5,1.5], say:['Hold it…','Breathe…'], view:'side', hold_only:1, steps:['Sit with your knees bent.','Lean back a little and lift your feet off the floor.','Reach your arms forward. Back straight, and hold.'], oops:'Don’t round your back. Put your toes down if you need to.'};
const BRIDGE_UP = D.bridge.kf[1];
D.bridgemarch = {...D.bridge, kf:[BRIDGE_UP, o(BRIDGE_UP,{lN:{a:[-75,20]}})], t:[0.8,1], say:['Lift one foot…','Down slowly…'], hold:[0.3,0.8], track:'',
  steps:['Lie on your back, knees bent, and lift your hips up.','Keep your hips high and level while you lift one foot.','Lower it slowly, then do the other side.'], oops:'Don’t let your hips drop or tip.'};
D.crabtouch = {...D.crab, kf:[D.crab.kf[0], o(D.crab.kf[0],{lN:{t:[70,52]},aF:{t:[64,54]}}), D.crab.kf[0], o(D.crab.kf[0],{lF:{t:[70,52]},aN:{t:[64,54]}})], t:[0.6,0.6,0.6,0.6], say:['Tap!','Down','Other side','Down'], hold:[0.2,0.3,0.2,0.3],
  steps:['Sit down, hands on the floor behind you.','Lift your bottom up off the floor.','Kick one foot up and tap it with the opposite hand. Switch.']};
D.carry = {kf:[o(STAND,{lN:{t:[60,92]},lF:{t:[40,90]},aN:{a:[90,90]}}), o(STAND,{lN:{t:[40,90]},lF:{t:[60,92]},aN:{a:[90,90]}})], t:[0.8,0.8], say:['Slow step…','Slow step…'], hold:[0.1,0.1], props:{db1:1}, view:'side',
  steps:['Pick the weight up with a flat back and bent knees.','Hold it at your side like a suitcase.','Walk tall with slow steps, then put it down gently.'], oops:'Don’t lean to the side.'};

// Which demo fits an exercise: its "demo" field if set, else words in its id and name.
const RULES = [[/dead.?bug/,'deadbug'],[/crab/,'crab'],[/bicycle|bike.?leg/,'bicycle'],[/bike|cycling|recumbent/,'bike'],[/wall.?sit/,'wallsit'],[/squat.?jump|jump.?squat/,'squatjump'],[/split|bulgarian/,'splitsquat'],[/squat/,'squat'],
  [/push.?up/,'pushup'],[/side.?plank/,'sideplank'],[/plank/,'plank'],[/lunge/,'lunge'],[/superman/,'superman'],[/bear/,'bear'],
  [/mountain|climber/,'climber'],[/hollow/,'hollow'],[/jack|star.?jump/,'jacks'],[/high.?knee|skip|march/,'highknees'],[/bridge|hip.?thrust/,'bridge'],
  [/hang/,'hang'],[/deadlift|rdl|hinge|swing|good.?morning/,'hinge'],[/barbell.*row|bent.?over.?row/,'bbrow'],[/row/,'row'],[/bench|incline|chest.?press/,'bench'],[/press|ohp/,'ohp']];
function demoFor(e){
  if (!e) return null;
  if (e.demo) return D[e.demo] || null;
  const s = ((e.id||'')+' '+(e.name||'')).toLowerCase();
  for (const [re, k] of RULES) if (re.test(s)) return D[k];
  return null;
}
// Seconds one rep takes when following the figure.
const repSecs = d => d.t.reduce((a,b)=>a+b,0) + (d.hold||[]).reduce((a,b)=>a+b,0);

// The pose at time ts (seconds), plus the label and the number of whole loops done.
function poseAt(d, ts){
  const n = d.kf.length, seg = []; let total = 0;
  for (let k = 0; k < n; k++){ const h = (d.hold||[])[k]||0; seg.push([k, h, d.t[k]]); total += h + d.t[k]; }
  const loops = Math.floor(ts/total); let x = ts - loops*total;
  for (const [k, h, t] of seg){
    if (x < h) return {p:d.kf[k], say:d.say[k], loops};
    x -= h; if (x < t) return {p:mix(d.kf[k], d.kf[(k+1)%n], d.even ? x/t : ease(x/t)), say:d.say[k], loops};
    x -= t;
  }
  return {p:d.kf[0], say:d.say[0], loops};
}

function drawFigure(ctx, w, h, d, p, col){
  const s = Math.min(w, h)/108, ox = (w - 100*s)/2, oy = (h - 100*s)/2 + 2*s, J = joints(p);   // small margin so raised arms stay in view
  const P = q => [ox + q[0]*s, oy + q[1]*s];
  ctx.lineCap = ctx.lineJoin = 'round';
  const line = (pts, c, lw) => { ctx.strokeStyle = c; ctx.lineWidth = lw*s; ctx.beginPath(); pts.forEach((q,k)=>{const [x,y]=P(q); k?ctx.lineTo(x,y):ctx.moveTo(x,y)}); ctx.stroke(); };
  const pr = d.props || {};
  if (!pr.nofloor) line([[2,93.5],[98,93.5]], '#CFC7E3', 1.5);
  if (pr.wall) line([[pr.wall,20],[pr.wall,93.5]], '#CFC7E3', 2);
  if (pr.bar) line([[20,pr.bar],[80,pr.bar]], '#8C83A3', 2.5);
  if (pr.rack){ const [x,y] = pr.rack; line([[x,y-8],[x,93]], '#CFC7E3', 3); line([[x-.1,y],[x+.1,y]], '#8C83A3', 6); }
  if (pr.bench){ const [x1,y,x2] = pr.bench; line([[x1,y+4],[x2,y+4]], '#CFC7E3', 5); line([[x1+6,y+4],[x1+6,93]], '#CFC7E3', 2); line([[x2-6,y+4],[x2-6,93]], '#CFC7E3', 2); }
  if (pr.bike){ const [cx,cy] = pr.bike, c = '#CFC7E3';
    line([[14,92],[86,92]], c, 3); line([[34,75],[34,92]], c, 3); line([[34,84],[cx,cy],[76,92]], c, 3);   // base and frame
    line([[27,74],[43,74]], c, 5); line([[25,72],[17,42]], c, 5);                                         // seat and backrest
    line([[cx+3,cy],[63,42]], c, 3); line([[63,49],[53,50]], '#8C83A3', 2.5); line([[60,38],[66,46]], '#8C83A3', 5);   // mast, handlebar, screen
    const [x,y] = P([cx,cy]); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 9*s, 0, 7); ctx.fill(); }
  const front = d.view === 'front', far = front ? col.main : col.far;
  const foot = (k, a) => { const sh = Math.atan2(a[1]-k[1], a[0]-k[0])/R; return add(a, dir(front ? 90 : sh - 90), LEN.foot); };
  // far side first, so the near arm and leg are drawn on top
  line([J.hipF, J.kF, J.aF], far, 6); if (!front && !pr.nofloor) line([J.aF, foot(J.kF, J.aF)], far, 5);
  line([J.shF, J.eF, J.wF], far, 5);
  line([J.hipN, J.hipF], col.main, 6); line([J.shN, J.shF], col.main, 6);
  line([J.hip, J.sh], col.main, 7);
  line([J.hipN, J.kN, J.aN], col.main, 6); if (!front && !pr.nofloor) line([J.aN, foot(J.kN, J.aN)], col.main, 5);
  line([J.shN, J.eN, J.wN], col.main, 5);
  if (pr.db || pr.db1) for (const wr of pr.db1 ? [J.wN] : [J.wN, J.wF]) line([add(wr,[-1,0],4), add(wr,[1,0],4)], col.prop, 4.5);
  const [hx, hy] = P(J.head); ctx.fillStyle = col.main; ctx.beginPath(); ctx.arc(hx, hy, 6.5*s, 0, 7); ctx.fill();
}

// Every demo canvas on the page is redrawn by one animation loop.
// A canvas with data-start set counts reps from that moment (used by "Count for me").
const COL = {main:'#4B2E83', far:'#B9A9DB', prop:'#1D1530'};
let raf = 0;
function frame(now){
  raf = 0; const list = document.querySelectorAll('canvas.demo'); if (!list.length) return;
  for (const c of list){
    const d = D[c.dataset.demo]; if (!d) continue;
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const W = Math.round(r.width*dpr), H = Math.round(r.height*dpr);
    if (c.width !== W || c.height !== H){ c.width = W; c.height = H; }
    const t0 = +(c.dataset.start || c.dataset.born || (c.dataset.born = now));
    const {p, say, loops} = poseAt(d, (now - t0)/1000);
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H); drawFigure(ctx, W, H, d, p, COL);
    const lab = c.parentElement && c.parentElement.querySelector('.say'); if (lab && lab.textContent !== (say||'\u00a0')) lab.textContent = say || '\u00a0';
    if (c.dataset.start && c.onloop) c.onloop(loops);
  }
  raf = requestAnimationFrame(frame);
}
function animate(){ if (!raf) raf = requestAnimationFrame(frame); }
function keyOf(d){ for (const k in D) if (D[k] === d) return k; return ''; }

window.Demos = {lib:D, demoFor, repSecs, keyOf, animate, poseAt, joints, draw:(ctx,w,h,d,p)=>drawFigure(ctx,w,h,d,p,COL)};
})();
