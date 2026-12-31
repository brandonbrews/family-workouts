// Keeps the screen from dimming or locking during a workout. Uses the page's globals: A, $, timerEnd.
// The browser drops the lock whenever the app is left, so it's asked for again on the way back.
// After 20 minutes with no taps and no timer running, the screen may sleep: someone forgot to finish.
const AWAKE = {can: 'wakeLock' in navigator, want: false, lock: null, asking: false, until: 0, h: 0};
const AWAKE_IDLE = 20 * 60e3;
const awakeOn = () => localStorage.getItem('wk_awake') !== '0';   // on unless someone turns it off on this device
function stayAwake(){ AWAKE.want = true; awakeTouch(); }
function letSleep(){ AWAKE.want = false; awakeSync(); }
function awakeTouch(){ if (!AWAKE.want) return; AWAKE.until = Date.now() + AWAKE_IDLE; awakeSync(); }
async function awakeSync(){
  if (!AWAKE.can) return;
  clearTimeout(AWAKE.h);
  const until = Math.max(AWAKE.until, timerEnd + AWAKE_IDLE), left = until - Date.now();
  const need = () => AWAKE.want && awakeOn() && left > 0 && document.visibilityState === 'visible';
  if (!need()) { const l = AWAKE.lock; AWAKE.lock = null; if (l) l.release().catch(() => {}); return; }
  AWAKE.h = setTimeout(awakeSync, left + 500);
  if (AWAKE.lock || AWAKE.asking) return;
  AWAKE.asking = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (need()) { AWAKE.lock = l; l.addEventListener('release', () => { if (AWAKE.lock === l) AWAKE.lock = null; }); }
    else l.release().catch(() => {});
  } catch(e) {}   // refused, like in battery saver: the next tap tries again
  AWAKE.asking = false;
}
function awakeToggle(){
  localStorage.setItem('wk_awake', awakeOn() ? '0' : '1'); awakeTouch(); awakeSync();
  document.querySelectorAll('.awakebtn').forEach(b => { b.textContent = awakeLabel(); b.setAttribute('aria-pressed', awakeOn()); });
}
const awakeLabel = () => awakeOn() ? '☀️ Screen stays on' : '🌙 Screen can sleep';
const awakeButton = () => AWAKE.can ? `<button class="ghost awakebtn" aria-pressed="${awakeOn()}" onclick="awakeToggle()">${awakeLabel()}</button>` : '';
document.addEventListener('pointerdown', awakeTouch);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? awakeTouch() : awakeSync());
