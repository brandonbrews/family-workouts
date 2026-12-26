// Cloudflare Worker: logs workouts to a Google Sheet and serves the leaderboard.
// Music: the Sonos bridge on the home Pi (sonos-bridge/bridge.py) keeps a WebSocket open to /sonos/bridge,
// held by the SonosHub Durable Object below. The app asks the hub to play/pause; the hub passes it to the Pi.
// Secrets: SA_EMAIL, SA_KEY (service-account private key), SHEET_ID, workout-pin (the family PIN; FAMILY_PIN also works). Var: ALLOWED_ORIGIN.
// routines.json (family names, emoji and workouts) is kept out of git and bundled in at deploy time,
// so names are only ever sent to someone who knows the PIN. See routines.example.json for its shape.
import routines from './routines.json';
import { DurableObject } from 'cloudflare:workers';
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const enc = s => b64u(new TextEncoder().encode(s));

async function token(env){
  const now = Math.floor(Date.now()/1000);
  const head = enc(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const claim = enc(JSON.stringify({iss:env.SA_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const pem = env.SA_KEY.replace(/\\n/g,'\n').replace(/-----[A-Z ]+-----/g,'').replace(/\s/g,'');
  const key = await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(head+'.'+claim));
  const r = await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion='+head+'.'+claim+'.'+b64u(sig)});
  return (await r.json()).access_token;
}
const api = (env,t,path,opt={}) => fetch(`https://sheets.googleapis.com/v4/spreadsheets/${env.SHEET_ID}${/^[:?]/.test(path)?'':'/'}${path}`,{...opt,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'}});
const monday = d => { const x = new Date(d+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7)); return x.toISOString().slice(0,10); };

export default { async fetch(req, env){
  const cors = {'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN||'*','Access-Control-Allow-Headers':'Content-Type,X-Pin','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  const out = (o,s=200) => new Response(JSON.stringify(o),{status:s,headers:{...cors,'Content-Type':'application/json'}});
  if (req.method==='OPTIONS') return new Response(null,{headers:cors});
  const pin = env['workout-pin'] ?? env.FAMILY_PIN;
  if (!pin || req.headers.get('X-Pin')!==pin){
    // Each wrong PIN counts against the caller's IP; too many in a minute gets 429 so the PIN can't be brute-forced quickly.
    const lim = env.PIN_LIMITER && await env.PIN_LIMITER.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'});
    return lim && !lim.success ? out({error:'too many tries, wait a minute'},429) : out({error:'bad pin'},401);
  }
  const url = new URL(req.url);
  if (req.method==='GET' && url.pathname==='/routines') return out(routines);
  if (url.pathname.startsWith('/sonos')){
    if (!env.SONOS) return out({error:'music is not set up on the Worker yet'},501);
    const hub = env.SONOS.get(env.SONOS.idFromName('home'));
    if (url.pathname==='/sonos/bridge') return hub.fetch(req);   // the Pi connecting (WebSocket)
    if (req.method==='GET' && url.pathname==='/sonos') return out(await hub.info());
    if (req.method==='POST' && url.pathname==='/sonos/settings') return out(await hub.saveSettings(await req.json()));
    if (req.method==='POST' && url.pathname==='/sonos/cmd') return out(await hub.command(await req.json()));
    return out({error:'not found'},404);
  }
  const t = await token(env);

  if (req.method==='POST' && url.pathname==='/log'){
    const {session:s, sets} = await req.json();
    const put = (tab,rows) => api(env,t,`values/${tab}!A:I:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,{method:'POST',body:JSON.stringify({values:rows})});
    await put('Sets', sets.map(x=>[x.date,x.person,x.workout,x.ex,x.name,x.set,x.reps,x.load,x.secs]));
    await put('Sessions', [[s.date,s.person,s.workout,s.sets]]);
    return out({ok:true});
  }

  // One person's newest workouts with every set, so any device can show, edit and learn from them.
  if (req.method==='GET' && url.pathname==='/history'){
    const got = await api(env,t,'values:batchGet?ranges=Sets!A:I&ranges=Sessions!A:D&valueRenderOption=UNFORMATTED_VALUE');
    if (!got.ok) return out({error:'could not read the sheet'},502);
    const [sets, sessions] = (await got.json()).valueRanges.map(v=>v.values||[]), who = url.searchParams.get('person');
    // The tabs share no id. Split Sets into runs (a run ends when the person or workout changes, or a set repeats),
    // then give each session the first unused run of its length.
    const runs = []; let last, seen;
    for (const r of sets){
      const key = r[1]+'|'+r[2], set = r[3]+'|'+r[5];
      if (key!==last || seen.has(set)){ runs.push({key,rows:[]}); seen = new Set(); last = key; }
      seen.add(set); runs[runs.length-1].rows.push(r);
    }
    const take = ([date,person,workout,n]) => {
      const key = person+'|'+workout, fits = rows => rows.length===+n && rows[rows.length-1][0]===date;
      let from = runs.findIndex(x=>!x.used && x.key===key && fits(x.rows)), to = from;
      // A plan that lists the same exercise twice makes several runs in a row: join them.
      for (let a=0;from<0 && a<runs.length;a++){
        let rows = [];
        for (let b=a;b<runs.length && !runs[b].used && runs[b].key===key && rows.length<+n;b++){ rows = rows.concat(runs[b].rows); if (fits(rows)){ from = a; to = b; break; } }
      }
      if (from<0) return [];   // changed by hand in the Sheet: listed without its sets
      return runs.slice(from,to+1).flatMap(x=>{ x.used = 1; return x.rows; });
    };
    const num = v => Number(v)||0;
    const all = sessions.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x[0]||'') && x[1]===who).map(x=>({date:x[0],workout:x[2],sets:num(x[3]),
      rows:take(x).map(r=>({date:r[0],ex:String(r[3]??''),name:String(r[4]??''),set:num(r[5]),reps:num(r[6]),load:num(r[7]),secs:num(r[8])}))}))
      .sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
    // plan: how many workouts from their plan they've ever done (runs, swims etc. don't count), which decides what's up next.
    return out({plan:all.filter(x=>!x.rows[0]?.ex.startsWith('other_')).length, more:all.length>60, sessions:all.slice(-60)});
  }

  // Every weighted set one person has logged, plus their body weights, for the charts.
  // Body weights live in their own tab, Body (date, person, pounds), made the first time one is saved.
  if (url.pathname==='/weights'){
    const readBody = async () => { const r = await api(env,t,'values/Body!A:C?valueRenderOption=UNFORMATTED_VALUE');
      return r.ok ? (await r.json()).values||[] : r.status===400 ? null : undefined; };   // null: no such tab yet. undefined: Google had a problem
    const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d||'');
    if (req.method==='GET'){
      const who = url.searchParams.get('person');
      const [r, body] = await Promise.all([api(env,t,'values/Sets!A:I?valueRenderOption=UNFORMATTED_VALUE'), readBody()]);
      if (!r.ok || body===undefined) return out({error:'could not read the sheet'},502);
      const byDate = (a,b) => a.date<b.date?-1:a.date>b.date?1:0;
      return out({
        lifts:((await r.json()).values||[]).filter(x=>isDate(x[0]) && x[1]===who && +x[6]>0 && +x[7]>0)
          .map(x=>({date:x[0],ex:String(x[3]),name:String(x[4]??x[3]),reps:+x[6],load:+x[7]})).sort(byDate),
        body:(body||[]).filter(x=>isDate(x[0]) && x[1]===who && +x[2]>0).map(x=>({date:x[0],lb:+x[2]})).sort(byDate)});
    }
    if (req.method==='POST'){
      const {person, date, lb} = await req.json();
      if (!Object.hasOwn(routines.people,person) || !isDate(date) || typeof lb!=='number' || !(lb>=0 && lb<1000)) return out({error:'bad weight'},400);
      let body = await readBody();
      if (body===undefined) return out({error:'could not read the sheet'},502);
      if (body===null){
        const made = await api(env,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addSheet:{properties:{title:'Body'}}}]})});
        if (!made.ok) return out({error:'could not change the sheet'},502);
        body = [];
      }
      // One row per person per day: saving again replaces it, and 0 means removed.
      const at = body.findIndex(x=>x[0]===date && x[1]===person), values = JSON.stringify({values:[[date,person,lb]]});
      const r = at>=0 ? await api(env,t,`values/Body!A${at+1}:C${at+1}?valueInputOption=RAW`,{method:'PUT',body:values})
        : lb ? await api(env,t,'values/Body!A:C:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{method:'POST',body:values}) : {ok:true};
      return r.ok ? out({ok:true}) : out({error:'could not change the sheet'},502);
    }
  }

  // Fix or delete a workout that's already in the Sheet. The app sends the rows as they were and as they should be
  // (no new rows means delete). Nothing changes unless the old rows are found exactly as sent.
  if (req.method==='POST' && url.pathname==='/edit'){
    const {old, new:now} = await req.json();
    const setRow = x => [x.date,x.person,x.workout,x.ex,x.name,x.set,x.reps,x.load,x.secs], sesRow = s => [s.date,s.person,s.workout,s.sets];
    if (!old?.sets?.length || !old.session || !now?.session || !Array.isArray(now.sets)) return out({error:'bad edit'},400);
    const got = await api(env,t,'values:batchGet?ranges=Sets!A:I&ranges=Sessions!A:D&valueRenderOption=UNFORMATTED_VALUE');
    const meta = await api(env,t,'?fields=sheets.properties(sheetId,title)');
    if (!got.ok || !meta.ok) return out({error:'could not read the sheet'},502);
    const [sets, sessions] = (await got.json()).valueRanges.map(v=>v.values||[]);
    const ids = Object.fromEntries((await meta.json()).sheets.map(x=>[x.properties.title,x.properties.sheetId]));
    // Where a block of rows sits in a tab, newest match first; -1 if it isn't there.
    const same = (a=[],b) => b.every((v,k)=>String(a[k]??'')===String(v??''));
    const find = (tab,rows) => { for (let k=tab.length-rows.length;k>=0;k--) if (rows.every((r,j)=>same(tab[k+j],r))) return k; return -1; };
    const was = [old.sets.map(setRow), [sesRow(old.session)]], will = [now.sets.map(setRow), now.sets.length?[sesRow(now.session)]:[]];
    const at = [find(sets,was[0]), find(sessions,was[1])];
    if (at.includes(-1)){
      // A retry after the first answer got lost: the new rows are already there (or, for a delete, the old ones are gone from both tabs).
      const done = now.sets.length ? find(sets,will[0])>=0 && find(sessions,will[1])>=0 : at.every(k=>k<0);
      return done ? out({ok:true}) : out({error:'workout not found in the sheet'},409);
    }
    const cell = v => ({userEnteredValue: typeof v==='number' ? {numberValue:v} : {stringValue:String(v??'')}});
    const requests = ['Sets','Sessions'].flatMap((name,k)=>{
      const sheetId = ids[name], from = at[k], n = will[k].length, rows = (a,b) => ({sheetId,dimension:'ROWS',startIndex:a,endIndex:b});
      return [...(n ? [{insertDimension:{range:rows(from,from+n)}},
        {updateCells:{start:{sheetId,rowIndex:from,columnIndex:0},fields:'userEnteredValue',rows:will[k].map(r=>({values:r.map(cell)}))}}] : []),
        {deleteDimension:{range:rows(from+n,from+n+was[k].length)}}];
    });
    // One batch, so both tabs change together or not at all.
    const r = await api(env,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests})});
    return r.ok ? out({ok:true}) : out({error:'could not change the sheet'},502);
  }

  if (req.method==='GET' && url.pathname==='/leaderboard'){
    // Read the whole tab: the app's first workout landed in row 1 (there is no header row), so A2 would skip it.
    const r = await (await api(env,t,'values/Sessions!A:D')).json();
    // "This week" follows the family's clock (Pacific), not UTC, so Sunday evening still counts as this week.
    const local = new Date().toLocaleDateString('en-CA',{timeZone:env.TZ||'America/Los_Angeles'});
    const rows = (r.values||[]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x[0]||'')), thisWeek = monday(local), P = {};
    for (const [date,person] of rows){
      const p = P[person] ||= {person,total:0,week:0,weeks:{},months:{},days:[]};
      p.total++; const w = monday(date); p.weeks[w] = (p.weeks[w]||0)+1;
      const m = String(date).slice(0,7); p.months[m] = (p.months[m]||0)+1;   // workouts per month, e.g. "2026-12": 4
      if (w===thisWeek) p.days.push(date);                                    // dates worked out this week (for Elara's sticker chart)
    }
    const list = Object.values(P).map(p=>{ p.week = p.weeks[thisWeek]||0;
      const pts = n => n*10 + (n>=3?5:0);   // 10 per workout, +5 bonus for 3+ in a week
      p.points = pts(p.week); p.alltime = Object.values(p.weeks).reduce((a,n)=>a+pts(n),0);
      p.name = routines.people?.[p.person]?.name || p.person; delete p.weeks; return p; });
    return out({weekOf:thisWeek,people:list.sort((a,b)=>b.points-a.points||b.alltime-a.alltime)});
  }
  return out({error:'not found'},404);
}};

// One hub for the house. The Pi's WebSocket uses the hibernation API, so an idle connection costs nothing;
// its "ping" messages are answered with "pong" without waking the hub.
export class SonosHub extends DurableObject {
  constructor(ctx, env){
    super(ctx, env); this.waiting = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
  }
  async fetch(req){
    if (req.headers.get('Upgrade')!=='websocket') return new Response('expected a WebSocket', {status:426});
    for (const old of this.ctx.getWebSockets('bridge')) try { old.close(1000,'replaced by a newer connection'); } catch(e){}
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, ['bridge']);
    return new Response(null, {status:101, webSocket:client});
  }
  async webSocketMessage(ws, text){
    let m; try { m = JSON.parse(text); } catch(e){ return; }
    if (m.op==='status') await this.ctx.storage.put('status', {rooms:m.rooms||[], favorites:m.favorites||[], at:Date.now()});
    if (m.op==='result'){ const w = this.waiting.get(m.id); if (w){ this.waiting.delete(m.id); w(m); } }
  }
  async webSocketClose(ws, code){ try { ws.close(code, 'bye'); } catch(e){} }
  async settings(){ return (await this.ctx.storage.get('settings')) || {room:'', people:{}}; }
  async info(){
    const status = (await this.ctx.storage.get('status')) || {rooms:[], favorites:[]};
    return {online:this.ctx.getWebSockets('bridge').length>0, ...status, settings:await this.settings()};
  }
  // settings: {room: "Garage", people: {brandon: {favorite: "Brandon's Mix"}, ...}}. Partial updates merge in.
  async saveSettings(body){
    const s = await this.settings();
    if (typeof body.room==='string') s.room = body.room.slice(0,100);
    for (const [id,p] of Object.entries(body.people||{})) s.people[id.slice(0,40)] = {favorite:String(p?.favorite||'').slice(0,200)};
    await this.ctx.storage.put('settings', s);
    return this.info();
  }
  // {op:"play", person:"asa"} plays that person's favorite; {op:"pause"} / {op:"resume"} act on the family speaker.
  // {op:"play", favorite:"..."} plays a favorite directly (the "Try it" button). Waits up to 8 s for the Pi's answer.
  async command(body){
    const s = await this.settings(), op = body.op;
    if (!['play','pause','resume','refresh'].includes(op)) return {ok:false, message:'unknown command'};
    const ws = this.ctx.getWebSockets('bridge')[0];
    if (!ws) return {ok:false, message:'The music helper on the Pi is not connected'};
    const room = body.room || s.room;
    if (!room && op!=='refresh') return {ok:false, message:'Pick a speaker in Music settings first'};
    const favorite = body.favorite || s.people[body.person]?.favorite;
    if (op==='play' && !favorite) return {ok:false, message:'No music picked for this person'};
    const id = crypto.randomUUID();
    const answer = new Promise(res => { this.waiting.set(id, res); setTimeout(() => { if (this.waiting.delete(id)) res({ok:false, message:'The Pi did not answer in time'}); }, 8000); });
    try { ws.send(JSON.stringify({id, op, room, favorite})); } catch(e){ this.waiting.delete(id); return {ok:false, message:'Could not reach the Pi'}; }
    const r = await answer;
    return {ok:!!r.ok, message:r.message||'', favorite, room};
  }
}
