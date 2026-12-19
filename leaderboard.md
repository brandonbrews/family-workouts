---
layout: default
title: Leaderboard
---
<div id="lb" style="max-width:640px;margin:0 auto;padding:20px;color:#fff;font-family:system-ui,sans-serif">Loading…</div>
<script>
const URL_="https://workout-log.brandonhorn.workers.dev/leaderboard";
async function load(){
  let pin=localStorage.getItem("familyPin")||prompt("Family PIN");
  const r=await fetch(URL_,{headers:{"X-Pin":pin}});
  if(r.status===429){document.getElementById("lb").textContent="Too many wrong PINs. Wait a minute, then reload.";return}
  if(r.status===401){localStorage.removeItem("familyPin");document.getElementById("lb").textContent="Wrong PIN. Reload to try again.";return}
  localStorage.setItem("familyPin",pin);
  const d=await r.json(),el=document.getElementById("lb");
  el.innerHTML="<h1>This week</h1><p>Week of "+d.weekOf+". 10 points per workout, +5 for 3 or more.</p>"+
   d.people.map((p,i)=>"<div style='display:flex;justify-content:space-between;font-size:26px;padding:10px 0;border-bottom:1px solid #fff4'><span>"+(i+1)+". "+(p.name||p.person)+"</span><span>"+p.points+" pts · "+p.week+" workouts</span></div>").join("")+
   "<p style='margin-top:20px;opacity:.8'>All-time: "+d.people.slice().sort((a,b)=>b.alltime-a.alltime).map(p=>(p.name||p.person)+" "+p.alltime).join(" · ")+"</p>";
}
load().catch(()=>{document.getElementById("lb").textContent="Couldn't reach the leaderboard."});
setInterval(()=>load().catch(()=>{}),300000);
</script>
