// Cloudflare Worker: logs workouts to a Google Sheet and serves the leaderboard.
// Secrets: SA_EMAIL, SA_KEY (service-account private key), SHEET_ID, workout-pin (the family PIN; FAMILY_PIN also works). Var: ALLOWED_ORIGIN.
// routines.json (family names, emoji and workouts) is kept out of git and bundled in at deploy time,
// so names are only ever sent to someone who knows the PIN. See routines.example.json for its shape.
import routines from './routines.json';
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
const api = (env,t,path,opt={}) => fetch(`https://sheets.googleapis.com/v4/spreadsheets/${env.SHEET_ID}/${path}`,{...opt,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'}});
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
  const t = await token(env);

  if (req.method==='POST' && url.pathname==='/log'){
    const {session:s, sets} = await req.json();
    const put = (tab,rows) => api(env,t,`values/${tab}!A:I:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,{method:'POST',body:JSON.stringify({values:rows})});
    await put('Sets', sets.map(x=>[x.date,x.person,x.workout,x.ex,x.name,x.set,x.reps,x.load,x.secs]));
    await put('Sessions', [[s.date,s.person,s.workout,s.sets]]);
    return out({ok:true});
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
