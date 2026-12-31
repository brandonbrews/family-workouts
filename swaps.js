// The planned exercise list (before and during a workout), and swapping an exercise for an equivalent one.
// Uses the page's globals: R, pid, W, i, s, A, $, fmt, show, pick, days, suggest, and grow/levelOf (coach.js), escH (edit.js).
//
// A swap lasts for this workout only: next time the plan is back to normal. Swapped sets are logged under the exercise
// that was really done, so "last time" weights and the charts stay right.

// What can be swapped in. gear: what it needs. own: keep its own rep count even in place of another weighted lift.
// like: a more demanding move, so people who lift only see it if their own plan already has one like this, or they have "full" (variety.js).
// vary: a variation, so it's offered even though the figure looks the same. most: the longest it makes sense to do in one go (seconds). demo: 'none' where no moving figure matches.
const MOVES = {
  // Legs
  ssb_squat:    {name:'Safety bar squat', emoji:'🏋️', gear:'Safety bar + rack', kind:'reps', reps:8, load:true, cue:'Brace, sit down between your heels, drive up. Set the rack’s safety arms first.'},
  back_squat:   {name:'Barbell back squat', like:/barbell.*squat|back squat/, emoji:'🏋️', gear:'Barbell + rack', kind:'reps', reps:8, load:true, cue:'Bar on your upper back muscles, not on your neck. Chest tall, knees out. Set the rack’s safety arms first.'},
  goblet_squat: {name:'Goblet squat', emoji:'🔔', gear:'Kettlebell', kind:'reps', reps:10, load:true, cue:'Kettlebell at your chest, elbows inside the knees, chest tall.'},
  air_squat:    {name:'Air squats', emoji:'🦵', gear:'', kind:'reps', reps:10, cue:'Two seconds down, one second up. Sit back like into a chair.'},
  wall_sit:     {name:'Wall sit', emoji:'🧱', gear:'', kind:'timed', secs:30, cue:'Back flat on the wall, knees over your ankles.'},
  db_split_squat: {name:'Dumbbell split squat', emoji:'🦵', gear:'Dumbbells', kind:'reps', reps:8, load:true, cue:'A dumbbell in each hand, arms straight down. Long stance, drop the back knee straight down. Reps are per side.'},
  kb_split_squat: {name:'Goblet split squat', emoji:'🔔', gear:'Kettlebell', kind:'reps', reps:8, load:true, cue:'Kettlebell at your chest, chest tall. Drop the back knee straight down. Reps are per side.'},
  bb_split_squat: {name:'Barbell split squat', like:/barbell.*squat|back squat/, emoji:'🏋️', gear:'Barbell + rack', kind:'reps', reps:8, load:true, cue:'Bar on your upper back. Get your balance before each rep, then drop the back knee straight down. Reps are per side.'},
  bw_split_squat: {name:'Split squat, no weight', emoji:'🦵', gear:'', kind:'reps', reps:10, cue:'Long stance, drop the back knee straight down. Hold a wall for balance if you need it. Reps are per side.'},
  lunge:        {name:'Lunges', emoji:'🚶', gear:'', kind:'reps', reps:8, cue:'Big step, back knee gently toward the floor. Reps are per leg.'},
  // Hips and hamstrings
  bb_rdl:       {name:'Barbell Romanian deadlift', like:/romanian|\brdl/, emoji:'🏋️', gear:'Barbell', kind:'reps', reps:8, load:true, cue:'Soft knees, hips back, bar close to your legs, back flat.'},
  db_rdl:       {name:'Dumbbell Romanian deadlift', like:/romanian|\brdl/, emoji:'🏋️', gear:'Dumbbells', kind:'reps', reps:10, load:true, cue:'Soft knees, push your hips back, weights slide down your thighs.'},
  trap_deadlift: {name:'Trap bar deadlift', emoji:'🏋️', gear:'Trap bar', kind:'reps', reps:8, load:true, cue:'Stand in the middle, handles at your sides. Chest up, push the floor away, stand tall.'},
  kb_deadlift:  {name:'Kettlebell deadlift', emoji:'🔔', gear:'Kettlebell', kind:'reps', reps:10, load:true, demo:'hinge', cue:'Bell between your feet. Hips back, flat back, stand up tall.'},
  kb_swing:     {name:'Kettlebell swing', like:/swing/, emoji:'🔔', gear:'Kettlebell', kind:'reps', reps:15, own:1, load:true, demo:'none', cue:'Hinge, don’t squat. Snap your hips; your arms just guide the bell.'},
  single_bridge: {name:'One-leg glute bridge', emoji:'🌉', gear:'', kind:'reps', reps:8, vary:1, demo:'bridgemarch', cue:'One foot flat, the other knee pulled in. Lift with one leg and keep your hips level. Reps are per side.'},
  glute_bridge: {name:'Glute bridges', emoji:'🌉', gear:'', kind:'reps', reps:12, cue:'Feet flat, squeeze your bottom, lift. Hold a second at the top.'},
  // Pushing
  bench_press:  {name:'Barbell bench press', emoji:'🛏️', gear:'Barbell + bench', kind:'reps', reps:8, load:true, cue:'Shoulder blades pinned back, bar to mid-chest, feet planted.'},
  db_bench:     {name:'Dumbbell bench press', emoji:'💪', gear:'Dumbbells + bench', kind:'reps', reps:10, load:true, cue:'Feet flat, shoulder blades pinched. Lower to your chest, press up. Palms can face each other. Keep your wrists straight.'},
  db_incline:   {name:'Incline dumbbell press', emoji:'📐', gear:'Dumbbells + bench', kind:'reps', reps:10, load:true, demo:'none', cue:'Bench at a low angle. Lower to your upper chest, press up. Palms can face each other. Keep your wrists straight.'},
  kb_floor:     {name:'Kettlebell floor press', emoji:'🔔', gear:'Kettlebells', kind:'reps', reps:10, load:true, demo:'none', cue:'Lie on the floor, knees bent. Upper arms touch the floor, then press up.'},
  pushup:       {name:'Push-ups', emoji:'⬆️', gear:'', vary:1, kind:'reps', reps:10, cue:'Hands under your shoulders, body straight, eyes on the floor so your neck stays long.'},
  pushup_slow:  {name:'Slow push-ups', emoji:'🐢', gear:'', vary:1, kind:'reps', reps:6, demo:'pushslow', cue:'Three seconds down, one second up. Harder than it sounds, with no extra weight.'},
  pushup_close: {name:'Close-grip push-ups', emoji:'🤏', gear:'', vary:1, kind:'reps', reps:8, demo:'pushup', cue:'Hands just inside your shoulders, elbows brushing your ribs. Works the backs of your arms more.'},
  pushup_wide:  {name:'Wide push-ups', emoji:'↔️', gear:'', vary:1, kind:'reps', reps:8, demo:'pushup', cue:'Hands a bit wider than your shoulders. Works your chest more. Stop if your shoulders pinch.'},
  pushup_stagger: {name:'Staggered push-ups', emoji:'🔀', gear:'', vary:1, kind:'reps', reps:8, demo:'pushup', cue:'One hand a few inches ahead of the other. Switch hands halfway through the set.'},
  pushup_knee:  {name:'Knee push-ups', emoji:'🦵', gear:'', vary:1, kind:'reps', reps:12, demo:'pushknee', cue:'The easier one. Straight line from your head to your knees, eyes on the floor.'},
  kid_wide:     {name:'Wide push-ups', emoji:'↔️', gear:'', vary:1, kind:'reps', reps:5, demo:'pushup', cue:'Hands a bit wider than your shoulders, body straight like a board.'},
  kid_knee:     {name:'Knee push-ups', emoji:'🦵', gear:'', vary:1, kind:'reps', reps:8, demo:'pushknee', cue:'Knees on the floor, straight from your head to your knees.'},
  kid_pushup:   {name:'Push-ups', emoji:'⬆️', gear:'', kind:'reps', reps:6, cue:'Straight body like a plank. Knees down is fine.'},
  bb_ohp:       {name:'Barbell overhead press', like:/overhead|\bohp/, emoji:'🙌', gear:'Barbell + rack', kind:'reps', reps:8, load:true, cue:'Ribs down, bar close to your face, press straight up. Look straight ahead.'},
  db_ohp:       {name:'Dumbbell overhead press', like:/overhead|\bohp/, emoji:'🙌', gear:'Dumbbells', kind:'reps', reps:10, load:true, cue:'Ribs down, press straight up, don’t arch your back.'},
  kb_ohp:       {name:'Kettlebell overhead press', like:/overhead|\bohp/, emoji:'🔔', gear:'Kettlebells', kind:'reps', reps:8, load:true, cue:'Ribs down, press straight up, biceps by your ear.'},
  pike_pushup:  {name:'Pike push-ups', like:/overhead|\bohp/, emoji:'🔺', gear:'', kind:'reps', reps:6, demo:'none', cue:'Hips high like an upside-down V. Lower the top of your head toward the floor.'},
  // Pulling
  db_row:       {name:'One-arm dumbbell row', emoji:'🚣', gear:'Dumbbell + bench', kind:'reps', reps:10, load:true, cue:'Hand and knee on the bench, flat back. Pull your elbow to your hip. Reps are per side.'},
  kb_row:       {name:'One-arm kettlebell row', emoji:'🔔', gear:'Kettlebell + bench', kind:'reps', reps:10, load:true, cue:'One hand on the bench, flat back. Pull the bell to your hip. Reps are per side.'},
  bb_row:       {name:'Barbell bent-over row', like:/barbell.*row|bent.?over/, emoji:'🏋️', gear:'Barbell', kind:'reps', reps:8, load:true, cue:'Hinge to a flat back, pull the bar to your belly button.'},
  inverted_row: {name:'Inverted row', like:/pull.?up|chin.?up|\bhang|inverted/, emoji:'🚣', gear:'Barbell in the rack', kind:'reps', reps:8, demo:'invrow', cue:'Bar locked in the rack at waist height. Hang under it, body straight, pull your chest up. Higher bar or bent knees makes it easier.'},
  pull_up:      {name:'Pull-ups', like:/pull.?up|chin.?up|\bhang|inverted/, emoji:'🧗', gear:'Pull-up bar', kind:'reps', reps:5, demo:'pullup', cue:'Start from a full hang, pull your chest toward the bar, lower slowly. Look straight ahead, and don’t reach with your chin.'},
  // Steps toward a pull-up (variety.js). They're only offered as part of that build-up.
  hang_feet:    {name:'Bar hang, feet helping', emoji:'🐒', gear:'Pull-up bar', kind:'timed', secs:20, demo:'hangfeet', cue:'Hold the bar with your feet resting on the floor or a bench. Let your legs carry as much weight as you need.'},
  hang_shrug:   {name:'Hanging shoulder pulls', emoji:'🐒', gear:'Pull-up bar', kind:'reps', reps:6, demo:'hangshrug', cue:'Hang with straight arms. Pull your shoulders down away from your ears, hold a second, let go slowly. It’s a small move.'},
  pull_up_feet: {name:'Pull-ups, feet helping', emoji:'🧗', gear:'Pull-up bar + bench', kind:'reps', reps:5, demo:'pullfeet', cue:'Feet on a bench under the bar. Pull with your arms and push with your legs only as much as you need. Look straight ahead.'},
  pull_up_slow: {name:'Slow pull-up lowering', emoji:'🐢', gear:'Pull-up bar + bench', kind:'reps', reps:3, demo:'pullslow', cue:'Step up from a bench so you start at the top. Lower for 5 slow seconds, then step up again. Look straight ahead.'},
  dead_hang:    {name:'Dead hang', like:/pull.?up|chin.?up|\bhang|inverted/, emoji:'🐒', gear:'Pull-up bar', kind:'timed', secs:20, cue:'Shoulders down away from your ears. Breathe.'},
  // Core
  plank:        {name:'Plank', emoji:'🧱', gear:'', kind:'timed', secs:30, cue:'Forearms down, one straight line, squeeze your bottom.'},
  kid_plank:    {name:'Plank', emoji:'🧱', gear:'', kind:'timed', secs:20, cue:'Straight like a board from head to heels.'},
  side_plank:   {name:'Side plank', emoji:'📐', gear:'', kind:'timed', secs:20, cue:'Elbow under your shoulder, hips up. Switch sides between sets.'},
  dead_bug:     {name:'Dead bug', emoji:'🪲', gear:'', kind:'reps', reps:8, demo:'deadbug', cue:'On your back. Reach one arm and the opposite leg away, lower back pressed down. Reps are per side.'},
  hollow:       {name:'Hollow hold', like:/hollow/, emoji:'🍌', gear:'', kind:'timed', secs:20, cue:'Lower back pressed into the floor, shoulders and legs just off it.'},
  mountain:     {name:'Slow mountain climbers', emoji:'⛰️', gear:'', kind:'reps', reps:12, cue:'High plank, one knee in at a time, hips low.'},
  bike_legs:    {name:'Bicycle legs', like:/bicycle/, emoji:'🚲', gear:'', kind:'timed', secs:20, demo:'bicycle', cue:'On your back, pedal your legs slowly in the air.'},
  superman:     {name:'Supermans', emoji:'🦸', gear:'', kind:'reps', reps:8, cue:'On your tummy, lift arms, chest and legs. Hold a second.'},
  farmer_carry: {name:'Farmer’s carry', emoji:'🧳', gear:'Kettlebells', kind:'timed', secs:30, demo:'none', cue:'A heavy bell in each hand. Walk tall, slow steps.'},
  suitcase:     {name:'Suitcase carry', emoji:'💼', gear:'Kettlebell', kind:'timed', secs:30, demo:'none', cue:'One bell, one side. Don’t lean. Switch hands halfway.'},
  // Variety for the kids' plans (variety.js)
  wide_squat:   {name:'Wide squats', emoji:'🤠', gear:'', kind:'reps', reps:10, vary:1, demo:'widesquat', cue:'Feet wide like a cowboy, toes out a little. Knees point the same way as your toes.'},
  squat_reach:  {name:'Squat and reach', emoji:'🙆', gear:'', kind:'reps', reps:10, vary:1, demo:'squatreach', cue:'Slow squat down, then stand up tall and reach for the ceiling.'},
  back_lunge:   {name:'Backward lunges', emoji:'🔙', gear:'', kind:'reps', reps:6, vary:1, demo:'backlunge', cue:'Step back, knee gently toward the floor, then step up again. Reps are per leg.'},
  side_lunge:   {name:'Side lunges', emoji:'↔️', gear:'', kind:'reps', reps:6, vary:1, demo:'sidelunge', cue:'Big step to the side, bend that knee, other leg straight. Reps are per leg.'},
  lunge_hold:   {name:'Lunge hold', emoji:'🗿', gear:'', kind:'timed', secs:15, vary:1, demo:'lungehold', cue:'Low lunge, chest tall, and freeze. Switch legs on the next set.'},
  chair_hold:   {name:'Invisible chair', emoji:'🪑', gear:'', kind:'timed', secs:15, vary:1, demo:'chairhold', cue:'Sit back like there’s a chair behind you, arms out in front. Hold it!'},
  skater:       {name:'Skater hops', emoji:'⛸️', gear:'', kind:'reps', reps:10, vary:1, demo:'skater', cue:'Hop side to side, one foot at a time. Land soft and stick it before the next hop.'},
  shoulder_tap: {name:'Plank shoulder taps', emoji:'👏', gear:'', kind:'reps', reps:10, vary:1, demo:'shouldertap', cue:'High plank. Tap one shoulder, then the other. Keep your hips still like a table.'},
  bear_hold:    {name:'Bear hold', emoji:'🐻', gear:'', kind:'timed', secs:15, vary:1, demo:'bearhold', cue:'Hands and toes on the floor, knees just off it, back flat. Hold and breathe.'},
  bird_dog:     {name:'Bird dogs', emoji:'🐕', gear:'', kind:'reps', reps:8, vary:1, demo:'birddog', cue:'On hands and knees. Reach one arm and the opposite leg out long, hold a second, then switch.'},
  swimmer:      {name:'Swimmers', emoji:'🏊', gear:'', kind:'timed', secs:20, vary:1, demo:'swimmer', cue:'On your tummy, lift up and flutter your arms and legs slowly. Look at the floor.'},
  boat:         {name:'Boat hold', emoji:'⛵', gear:'', kind:'timed', secs:15, vary:1, demo:'boat', cue:'Sit, lean back a little, lift your feet. Back straight. Bend your knees if it’s hard.'},
  bridge_march: {name:'Bridge marches', emoji:'🌉', gear:'', kind:'reps', reps:8, vary:1, demo:'bridgemarch', cue:'Hold your hips up high and lift one foot at a time, slowly.'},
  spider:       {name:'Spider crawl across the room', emoji:'🕷️', gear:'', kind:'done', vary:1, demo:'bear', cue:'Crawl low with your knees out wide to the sides. Sneaky and slow.'},
  crab_touch:   {name:'10 crab toe touches', emoji:'🦀', gear:'', kind:'done', vary:1, demo:'crabtouch', cue:'Crab position, bottom up. Kick one foot up and tap it with the opposite hand.'},
  gallop:       {name:'Gallop around the house', emoji:'🐴', gear:'', kind:'done', vary:1, demo:'none', cue:'Gallop like a horse. Switch your front foot halfway.'},
  kangaroo:     {name:'10 kangaroo hops', emoji:'🦘', gear:'', kind:'done', vary:1, demo:'none', cue:'Feet together, big bouncy hops. Land soft and quiet.'},
  rocket:       {name:'5 rocket jumps', emoji:'🚀', gear:'', kind:'done', vary:1, demo:'none', cue:'Crouch down small, count 3, 2, 1, and blast off! Land softly.'},
  tiptoe:       {name:'Tiptoe giraffe stand', emoji:'🦒', gear:'', kind:'timed', secs:10, vary:1, demo:'none', cue:'Up on your tippy toes, reach up tall like a giraffe.'},
  elephant:     {name:'Elephant walk', emoji:'🐘', gear:'', kind:'done', vary:1, demo:'none', cue:'Bend over, swing your arm like a trunk, and stomp across the room.'},
  duck:         {name:'Duck walk', emoji:'🦆', gear:'', kind:'done', vary:1, demo:'none', cue:'Squat down low and waddle across the room. Quack!'},
  freeze_dance: {name:'Freeze dance', emoji:'🕺', gear:'', kind:'done', vary:1, demo:'none', cue:'One song. When a grown-up stops the music, freeze!'},
  // Light weights for the older kids, only with a grown-up there (variety.js). hold: never suggests adding weight.
  kid_goblet:   {name:'Goblet squat, light', emoji:'🔔', gear:'Light dumbbell', kind:'reps', reps:10, load:true, hold:1, vary:1, demo:'goblet', cue:'Hug the weight to your chest with both hands. Sit down slowly, chest tall, then stand up.'},
  kid_deadlift: {name:'Deadlift, light', emoji:'🏋️', gear:'Light kettlebell', kind:'reps', reps:10, load:true, hold:1, vary:1, demo:'hinge', cue:'Weight between your feet. Push your hips back, flat back, then stand up tall. No swinging.'},
  kid_row:      {name:'One-arm row, light', emoji:'🚣', gear:'Light dumbbell', kind:'reps', reps:10, load:true, hold:1, vary:1, demo:'row', cue:'One hand on the bench, flat back. Pull your elbow to your hip, lower slowly. Reps are per side.'},
  kid_carry:    {name:'Suitcase walk, light', emoji:'🧳', gear:'Light dumbbell', kind:'reps', reps:10, load:true, hold:1, vary:1, demo:'carry', cue:'Hold the weight at one side like a suitcase and walk tall, 10 slow steps. Switch hands on the next set.'},
  // Cardio
  bike:         {name:'Recumbent bike', emoji:'🚴', gear:'Exercise bike', kind:'timed', secs:300, demo:'bike', cue:'Back against the seat, smooth steady pedaling. You should be able to talk.'},
  walk:         {name:'Brisk walk', emoji:'🚶', gear:'', kind:'timed', secs:300, demo:'none', cue:'Quick steps, swing your arms. You should be able to talk.'},
  jog:          {name:'Easy jog', emoji:'🏃', gear:'', kind:'timed', secs:300, demo:'none', cue:'Slow enough to talk. Walk breaks are fine.'},
  march:        {name:'March in place', emoji:'🥁', gear:'', kind:'timed', secs:300, most:600, demo:'highknees', cue:'Knees up, arms swinging, steady pace.'},
  jacks_timed:  {name:'Jumping jacks', emoji:'⭐', gear:'', kind:'timed', secs:30, most:60, demo:'jacks', cue:'Easy pace. Arms all the way up.'},
  knees_timed:  {name:'High knees', emoji:'🏃', gear:'', kind:'timed', secs:30, most:60, demo:'highknees', cue:'Knees up to hip height, light on your toes.'},
  skip:         {name:'Skip around the house', emoji:'🤸', gear:'', kind:'done', demo:'none', cue:'Big swinging arms, high knees.'},
  dance:        {name:'Dance party', emoji:'💃', gear:'', kind:'done', demo:'none', cue:'One song. Move everything!'},
  // Animal moves and balance
  squat_jump:   {name:'Squat jumps', emoji:'🚀', gear:'', kind:'reps', reps:6, cue:'Squat, jump, land soft and quiet like a cat.'},
  frog:         {name:'10 frog jumps', emoji:'🐸', gear:'', kind:'done', demo:'none', cue:'Squat low and hop like a frog. Ribbit!'},
  bunny:        {name:'10 bunny hops', emoji:'🐰', gear:'', kind:'done', demo:'none', cue:'Little hops, feet together, soft landings.'},
  star_jump:    {name:'10 star jumps', emoji:'⭐', gear:'', kind:'done', demo:'jacks', cue:'Arms and legs out wide like a star.'},
  bear_crawl:   {name:'Bear crawl across the room', emoji:'🐻', gear:'', kind:'done', cue:'Hands and feet on the floor, knees just off it.'},
  crab:         {name:'Crab walk across the room', emoji:'🦀', gear:'', kind:'done', cue:'Bottom up off the floor like a table.'},
  inchworm:     {name:'Inchworm across the room', emoji:'🐛', gear:'', kind:'done', demo:'none', cue:'Walk your hands out, then walk your feet up to them.'},
  flamingo:     {name:'Flamingo stand', emoji:'🦩', gear:'', kind:'timed', secs:10, demo:'none', cue:'Stand on one leg, then switch.'},
  statue:       {name:'Freeze like a statue', emoji:'🗿', gear:'', kind:'timed', secs:10, demo:'none', cue:'Pick a pose and don’t wiggle!'},
  airplane:     {name:'Airplane balance', emoji:'✈️', gear:'', kind:'timed', secs:10, demo:'none', cue:'One leg back, arms out like wings. Then switch.'},
};
// Kinds of movement: words that put an exercise in the group, and what's equivalent for people who lift (big)
// and for people whose plan has no weights (kid). The first group that matches wins.
const SWAPS = [
  {re:/\bbear|\bcrab|inchworm|crawl/, big:['bear_crawl','plank','mountain'], kid:['bear_crawl','crab','inchworm','frog']},
  {re:/carry|farmer/, big:['farmer_carry','suitcase','side_plank','plank'], kid:['bear_crawl','crab','kid_plank']},
  {re:/plank|dead ?bug|hollow|bicycle|bike leg|mountain|climber|superman|sit.?up|crunch|leg raise|bird.?dog|russian|ab wheel|pallof/,
    big:['plank','side_plank','dead_bug','hollow','bike_legs','mountain'], kid:['kid_plank','side_plank','hollow','bike_legs','superman','mountain']},
  {re:/flamingo|statue|balance|freeze/, big:['side_plank','plank'], kid:['flamingo','statue','airplane']},
  {re:/frog|bunny|star jump|\bhops?\b|squat jump|jump squat/, big:['air_squat','goblet_squat','jacks_timed'], kid:['squat_jump','frog','bunny','star_jump','air_squat']},
  {re:/lunge|split|bulgarian|step.?up/, big:['db_split_squat','kb_split_squat','bb_split_squat','bw_split_squat','goblet_squat','lunge','air_squat'], kid:['lunge','air_squat','wall_sit','frog']},
  {re:/squat|wall sit|leg press/, big:['ssb_squat','back_squat','goblet_squat','db_split_squat','kb_split_squat','air_squat','wall_sit'], kid:['air_squat','wall_sit','lunge','squat_jump','frog']},
  {re:/deadlift|\brdl|hinge|swing|good.?morning|bridge|hip thrust/, big:['bb_rdl','db_rdl','trap_deadlift','kb_deadlift','kb_swing','glute_bridge'], kid:['glute_bridge','superman','air_squat']},
  {re:/pull.?up|chin.?up|pull.?down|\bhang/, big:['pull_up','inverted_row','db_row','kb_row','dead_hang'], kid:['superman','bear_crawl','crab','kid_plank']},
  {re:/\brow|pull.?apart|face pull/, big:['db_row','kb_row','bb_row','inverted_row'], kid:['superman','crab','kid_plank']},
  {re:/overhead|\bohp|shoulder press|kbpress|military|push press|pike/, big:['bb_ohp','db_ohp','kb_ohp','pike_pushup'], kid:['kid_pushup','bear_crawl','crab']},
  {re:/push.?up/, big:['pushup','pushup_slow','pushup_close','pushup_wide','pushup_stagger','pushup_knee','db_bench','kb_floor'], kid:['kid_pushup','kid_wide','kid_knee','kid_plank','bear_crawl','crab']},
  {re:/press|bench|chest/, big:['bench_press','db_bench','db_incline','kb_floor','pushup'], kid:['kid_pushup','kid_plank','bear_crawl','crab']},
  {re:/bike|cycl|\brun|walk|\bjog|jack|jump rope|knees|march|skip|dance|cardio|elliptical/, steady:1,
    big:['bike','walk','jog','march','jacks_timed'], kid:['jacks_timed','knees_timed','skip','dance','star_jump']},
];
// Split squats can always be done with weight, so people who lift get a weight box on them even if their plan doesn't list one.
const canLoad = (e, lifts) => lifts && !e.load && e.kind === 'reps' && e.id !== 'bw_split_squat' && /split.?squat|bulgarian/i.test(`${e.id} ${e.name}`);
const swapMove = id => Object.hasOwn(MOVES, id) ? {id, ...MOVES[id]} : null;
const textOf = e => `${e.id} ${e.name}`.toLowerCase().replace(/_/g, ' ');
const groupOf = e => SWAPS.find(g => g.re.test(textOf(e)));
// In plans with weights, push-ups with the hands up on a bench become regular ones. Knee push-ups are the easier swap.
const flatPushup = (e, lifts) => lifts && /push.?up/.test(textOf(e)) && /incline|bench/i.test(`${textOf(e)} ${e.cue || ''}`)
  ? {...e, id: 'pushup', name: MOVES.pushup.name, cue: MOVES.pushup.cue, demo: 'pushup'} : e;

// ---------- Sore spots: which exercises load which joints ----------
// Matched on the id and name, so it covers both the plans and the swaps. When in doubt an exercise is listed.
const AREAS = {
  wrists:       {name:'Wrists', re:/push.?up|burpee|\bbear|\bcrab|spider|shoulder tap|bird dog|inchworm|mountain|climber|handstand|swing|front squat|bench press|barbell.*press|kettlebell.*press/, not:/dumbbell/},
  elbows:       {name:'Elbows', re:/push.?up|burpee|press|overhead|\bohp|pull.?up|chin.?up|inverted|\bhang|\bcrab|\bbear|inchworm|curl|tricep|\bdips?\b/},
  shoulders:    {name:'Shoulders', re:/push.?up|burpee|press|overhead|\bohp|pull.?up|chin.?up|inverted|\bhang|\bcrab|\bbear|spider|shoulder tap|inchworm|mountain|climber|side plank|swing|(lateral|front) raise|\bdips?\b/},
  neck:         {name:'Neck', re:/push.?up|overhead|\bohp|barbell.*squat|back squat|safety bar|swing|hollow|bicycle|bike leg|crunch|sit.?up|superman|swimmer|boat|shrug|pull.?up|chin.?up|inverted|\bhang|carry|farmer/},
  'lower back': {name:'Lower back', re:/deadlift|\brdl|swing|good.?morning|barbell.*(squat|row)|back squat|safety bar|bent.?over|hollow|bicycle|bike leg|superman|swimmer|boat|leg raise|sit.?up|crunch|carry|farmer|inchworm/},
  hips:         {name:'Hips', re:/lunge|split|bulgarian|step.?up|jump(?!ing jacks)|\bhops?\b|frog|bunny|knees|march|\bjog|\brun|skip|deadlift|\brdl|swing|barbell.*squat|back squat|safety bar|mountain|climber/},
  knees:        {name:'Knees', re:/squat|lunge|split|bulgarian|step.?up|wall sit|leg press|jump|jack|\bhops?\b|frog|bunny|knees|\bknee push|\bjog|\brun|skip|dance|burpee/},
  ankles:       {name:'Ankles', re:/lunge|split|bulgarian|jump|jack|\bhops?\b|frog|bunny|knees|march|\bjog|\brun|walk(?!ing lunge)|skip|dance|calf|flamingo|airplane|balance|burpee|inchworm/},
  // Feet: impact and long walks, plus anything done up on the toes. Knee push-ups are fine.
  feet:         {name:'Feet', re:/lunge|split|bulgarian|jump|jack|\bhops?\b|frog|bunny|knees|march|\bjog|\brun|walk|skip|dance|calf|flamingo|airplane|balance|burpee|inchworm|plank|push.?up|mountain|climber|\bbear|carry|farmer/, not:/knee push/},
};
// Kept on this device only, one list per person, until someone turns it off. It's never sent to the Sheet.
const soreAll = () => JSON.parse(localStorage.getItem('wk_sore') || '{}');
const sore = () => (soreAll()[pid] || []).filter(a => Object.hasOwn(AREAS, a));
const hurts = e => { const t = textOf(e); return sore().filter(a => AREAS[a].re.test(t) && !(AREAS[a].not && AREAS[a].not.test(t))); };
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// An exercise without the marks this file adds, so the plan's own version can be put back.
const bare = e => { const {was, auto, skip, keep, cut, mix, ...x} = e; return x; };
const baseOf = e => bare(e.was || e);
// When nothing similar is easy on a sore spot, these are offered instead: they work something else.
const OTHERS = {big:['glute_bridge','dead_bug','plank','side_plank','goblet_squat','db_row','db_bench'], kid:['glute_bridge','kid_plank','superman','hollow','bike_legs','wall_sit','statue']};

// Go through what's left of the workout: swap exercises that load a sore spot for similar ones that don't, or rest them
// when there's nothing similar. Undoes its own earlier changes, but leaves alone anything the person chose themselves (keep).
function applySore(){
  if (s === 1) while (i > 0 && W.ex[i - 1].skip) i--;   // so something rested by a mistaken tap can come back
  for (let k = W.ex.length - 1; k >= i; k--) {
    const e = W.ex[k], base = baseOf(e), now = e.auto ? base : e;
    let to = now;
    if (!now.keep && hurts(now).length) {
      const best = swapOptions(k)[0];
      to = best ? {...best, was: base, auto: 1} : {...base, skip: 1, auto: 1};
    }
    if (to.id !== e.id || !!to.skip !== !!e.skip) placeEx(k, to);
  }
}
function toggleSore(a){
  const all = soreAll(), mine = sore(); all[pid] = mine.includes(a) ? mine.filter(x => x !== a) : mine.concat(a);
  localStorage.setItem('wk_sore', JSON.stringify(all));
  const was = W.ex[i], set = s;
  applySore();
  if ($('planhead')) { planScreen(); drawSheet(); return; }
  nextUp(); afterChange(W.ex[i] !== was || s !== set); drawSheet();
}
// Step past exercises that are being rested.
function nextUp(){ while (W.ex[i] && W.ex[i].skip) { i++; s = 1; } }

// A move from the list, set up to stand in for `base`: the plan's own version if it has one, otherwise fitted to this person.
function fitMove(id, base, sets, plan, steady){
  const own = plan.find(x => x.id === id), m = swapMove(id);
  if (own) return {...own, gear: m.gear, vary: m.vary, warm: base.warm, rest: base.rest, sets};   // it's in their plan on another day: same reps and name as there
  if (m.reps && !m.load) m.reps = Math.max(3, Math.round(m.reps * (R.people[pid].scale || 1)));
  const n = {...grow(pid, {...m, sets: 1}, levelOf(pid)), warm: base.warm, rest: base.rest, sets};
  if (m.load && base.load && base.reps && !m.own) n.reps = base.reps;
  if (steady && m.kind === 'timed' && base.kind === 'timed') n.secs = base.secs;
  return n;
}
// The exercises that could replace number k of this workout, ready to do. Leaves out ones already in it and ones that
// load a sore spot. others: things that work something else, for when nothing similar is left.
function swapOptions(k, others){
  const e = W.ex[k], base = baseOf(e), g = others ? OTHERS : base.step ? {big: ['kb_row', 'db_row']} : groupOf(base); if (!g) return [];
  const plan = days(pid).flatMap(d => d.ex), lifts = plan.some(x => x.load);
  const little = !plan.some(x => x.kind === 'reps');   // the smallest kids' plans have no counted sets, so don't offer any
  const used = W.ex.concat(base);
  const has = re => plan.some(x => re.test(textOf(x)));
  const near = base.step && !others ? [base.step - 2, base.step].filter(n => STEPS[n]).map(n => ({...stepMove(n), sets: e.sets, note: n < base.step - 1 ? 'One step easier' : 'One step harder'})) : [];
  return near.concat(g[lifts ? 'big' : 'kid'].filter(id => !(lifts && MOVES[id].like && !has(MOVES[id].like) && !gets(pid, 'full'))).filter(id => !used.some(x => x.id === id || x.name.toLowerCase() === MOVES[id].name.toLowerCase())).map(id => {
    return fitMove(id, base, e.sets, plan, g.steady);
  })).filter(n => n.vary || n.load || base.load || !Demos.demoFor(n) || Demos.demoFor(n) !== Demos.demoFor(base))   // the same move under another name
    .filter(n => !hurts(n).length && !(little && n.kind === 'reps') && !(n.most && n.secs > n.most));
}

// Replace exercise k. Sets already done stay as they are: only the sets that are left change.
function doSwap(k, id){
  const e = W.ex[k]; if (!e || k < i) return drawSheet();
  const base = baseOf(e), back = id === base.id;
  const to = back ? base : swapOptions(k).concat(swapOptions(k, 1)).find(x => x.id === id);
  if (!to) return drawSheet();
  const now = k === i;
  placeEx(k, {...to, ...(back ? {} : {was: base}), keep: 1});
  closeSheet();
  if ($('planhead')) planScreen(); else afterChange(now);
}
// Redraw what's under the sheet if the exercise that's up now is a different one.
function afterChange(now){
  if (!now) return;
  if ($('nx') && W.ex[i]) $('nx').textContent = nextLine(); else show();   // a rest keeps counting
}
function placeEx(k, to){
  const e = W.ex[k], now = k === i, id = to.id, back = !to.was && !to.skip;
  const n = {...to, sets: e.sets}; if (to.was) n.was = {...to.was, sets: e.sets};
  // Typed-in numbers and "watched the demo" marks are kept by position, so they move along with the list.
  const moveMarks = (from, by) => {
    const at = q => q < from ? q : q + by;
    W.redo = Object.fromEntries(Object.entries(W.redo).map(([q, v]) => { const [a, b] = q.split(':'); return [at(+a) + ':' + b, v]; }));
    W.learned = Object.fromEntries(Object.entries(W.learned).map(([q, v]) => [at(+q), v]));
  };
  const forget = (q, from = 1) => { for (const x in W.redo) { const [a, b] = x.split(':'); if (+a === q && +b >= from) delete W.redo[x]; } };
  const prev = W.ex[k - 1];
  if (now && s > 1) {   // partway through: finish the old one here and add the new one after it
    forget(k, s); moveMarks(k + 1, 1);
    n.sets = e.sets - s + 1; if (n.was) n.was.sets = n.sets;
    W.ex.splice(k, 1, {...e, sets: s - 1, cut: 1}, n); i++; s = 1;
  } else if (now && back && prev && prev.cut && prev.id === id) {   // changed their mind: carry on with the old one
    forget(k); delete W.learned[k]; moveMarks(k + 1, -1);
    s = prev.sets + 1; i--; W.ex.splice(k - 1, 2, {...prev, sets: prev.sets + e.sets, cut: 0, keep: to.keep});
  } else { forget(k); delete W.learned[k]; W.ex[k] = n; }
}
const nextLine = () => `Next: ${W.ex[i].name}, set ${s}`;

// ---------- The list ----------
function exLine(e, noSets){
  const g = e.load ? suggest(e) : null, n = e.sets || 1;
  return [!noSets && (n > 1 || e.kind === 'reps') ? `${n} set${n > 1 ? 's' : ''}` : '', e.kind === 'reps' ? `${e.reps} reps` : e.kind === 'timed' ? fmt(e.secs) : '',
    g ? `${g.load} lb` : ''].filter(Boolean).join(' · ');
}
function planList(started){
  return `<ol class="plan">` + W.ex.map((e, k) => {
    const past = started && k < i, now = started && k === i;
    return `<li class="${past || e.skip ? 'past' : now ? 'now' : ''}"${now ? ' aria-current="step"' : ''}><span class="pe" aria-hidden="true">${e.skip ? '💤' : past ? '✓' : escH(e.emoji || '💪')}</span>
      <span class="pt"><b>${escH(e.name)}</b><small>${e.skip ? `Resting today, to spare your ${andList(hurts(e)) || 'sore spot'}` : `${now ? `Now: set ${s} of ${e.sets} · ` : past ? 'Done · ' : ''}${exLine(e, now)}`}</small>${e.was ? `<small>${e.mix ? 'Mixed in for' : 'Instead of'} ${escH(e.was.name)}${e.auto && hurts(e.was).length ? `, to spare your ${andList(hurts(e.was))}` : ''}</small>` : ''}${e.step && !past && !e.skip ? `<small>${stepNote(e)}</small>` : ''}${!past && !e.skip && hurts(e).length ? `<small class="warn">⚠️ Works your ${andList(hurts(e))}</small>` : ''}</span>
      ${past ? '' : `<button class="sw" onclick="swapSheet(${k})" aria-label="Swap ${escH(e.name)}">🔄 Swap</button>`}</li>`;
  }).join('') + `</ol>`;
}
// Shown after picking a workout, before it starts.
function planScreen(){
  const doing = W.ex.filter(e => !e.skip);
  A.classList.remove('twocol'); A.classList.add('wide');
  A.innerHTML = `<button class="ghost" onclick="pick(pid)">‹ Back</button><h2 id="planhead">${escH(W.name)}</h2>
    <div class="planintro">${W.light ? '' : `<p class="mute">${doing.length} exercise${doing.length === 1 ? '' : 's'}. Swap any you’re not up for today.</p>`}${lightButton()}${soreButton()}</div>${planList(false)}
    ${doing.length ? '<button class="pri startbtn" onclick="begin()">Start workout</button>' : '<p class="hint">Everything in this workout would bother a sore spot. Swap something in, or pick another day.</p>'}`;
}
const soreButton = () => `<button class="sec2 sore" onclick="soreSheet()">🩹 ${sore().length ? `Going easy on your ${andList(sore())}. Change` : 'Anything sore today?'}</button>`;
function begin(){ A.classList.remove('wide'); scrollTo(0, 0); if (typeof startMusic === 'function') startMusic(); show(); }
const planButtons = () => `<div class="tools"><button class="ghost" onclick="listSheet()">📋 All exercises</button><button class="ghost" onclick="swapSheet(i,1)">🔄 Swap this</button>${awakeButton()}</div>`;

// ---------- The sheet that opens over a workout ----------
// It sits on top of the page, so an exercise or rest timer keeps running underneath.
let SH = null;   // null when closed, else {k: exercise being swapped, or null for the list; direct: opened without the list; sore: picking sore spots}
function sheet(){
  let d = $('sheet');
  if (!d) { d = document.createElement('dialog'); d.id = 'sheet'; d.setAttribute('aria-labelledby', 'sheethead'); d.addEventListener('close', () => { SH = null; }); document.body.append(d); }
  return d;
}
function closeSheet(){ SH = null; const d = $('sheet'); if (d && d.open) d.close(); }
function listSheet(){ SH = {k: null}; drawSheet(); }
function swapSheet(k, direct){ SH = {k, direct: direct || !!$('planhead')}; drawSheet(); }
function soreSheet(){ SH = {k: null, sore: 1}; drawSheet(); }
function drawSheet(){
  if (!SH) return; const d = sheet();
  if (SH.k !== null && (!W.ex[SH.k] || SH.k < i)) SH = {k: null};   // a timer finished it while the choices were open
  if (SH.sore) {
    const on = sore(), y = d.scrollTop, back = $('planhead') ? 'closeSheet()' : 'listSheet()';
    d.innerHTML = `<div class="shtop"><h2 id="sheethead">Anything sore?</h2><button class="sec2" onclick="${back}">Done</button></div>
      <p class="mute">Tap what to go easy on. Exercises that load it get swapped or rested, until you turn it off here.</p>
      <div class="areas">${Object.entries(AREAS).map(([a, x]) => `<button class="${on.includes(a) ? 'on' : ''}" aria-pressed="${on.includes(a)}" onclick="toggleSore('${a}')">${x.name}</button>`).join('')}</div>
      <p class="oops">Stop if something hurts sharply. See a doctor about swelling, numbness, or pain that isn’t better in a week or two.</p>`;
    d.scrollTop = y;
  } else if (SH.k === null) {
    d.innerHTML = `<div class="shtop"><h2 id="sheethead">${escH(W.name)}</h2><button class="sec2" onclick="closeSheet()">Close</button></div>${soreButton()}${planList(true)}`;
  } else {
    const k = SH.k, e = W.ex[k], base = baseOf(e), near = swapOptions(k), other = !near.length && sore().length, opts = other ? swapOptions(k, 1) : near, own = e.was || e.skip, left = k === i && s > 1;
    const row = (o, note) => `<button class="opt" onclick="doSwap(${k},'${escH(o.id)}')"><span class="pe" aria-hidden="true">${escH(o.emoji || '💪')}</span><span class="pt"><b>${escH(o.name)}</b><small>${exLine({...o, sets: left ? e.sets - s + 1 : e.sets})}</small></span><em>${note}</em></button>`;
    d.innerHTML = `<div class="shtop"><h2 id="sheethead">Swap ${escH(e.name)}</h2><button class="sec2" onclick="${SH.direct ? 'closeSheet()' : 'listSheet()'}">${SH.direct ? 'Keep it' : '‹ List'}</button></div>
      <p class="mute">${!opts.length && !own ? 'There’s no close match for this one yet.' : `${other ? `Nothing similar is easy on your ${andList(sore())}. These work something else. ` : 'These do a similar job. '}${left ? 'The sets you’ve done stay logged. ' : ''}Next time your plan goes back to normal.`}</p>
      <div class="opts">${own ? row({...base, sets: e.sets}, hurts(base).length ? `Works your ${andList(hurts(base))}` : 'Your plan') : ''}${opts.map(o => row(o, o.note || o.gear || 'No equipment')).join('')}</div>`;
  }
  if (!d.open) d.showModal();
}
