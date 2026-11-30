const $ = (s, root=document) => root.querySelector(s);
const store = {
  get(){ try{return JSON.parse(localStorage.getItem("task_demo_v1")||"null")}catch{return null} },
  set(v){localStorage.setItem("task_demo_v1",JSON.stringify(v))}
};
let user=store.get(), page="landing", quizState=null, readState=null, cooldownTimer=null, quizTimer=null, chart=null;
const today=()=>new Date().toISOString().slice(0,10);
const fmt=n=>Number(n||0).toLocaleString("en-NG",{maximumFractionDigits:1});
const rand=s=>s[Math.floor(Math.random()*s.length)];
const code=(n=4)=>Array.from({length:n},()=>Math.random().toString(36).slice(2,3).toUpperCase()).join("");
function makeUser(name, ref=null){
  const recovery=`${rand(["APPLE","MANGO","RIVER","GREEN","NOVA","CLOUD"])}-${rand(["STONE","LION","BLOOM","STAR","OCEAN","PEARL"])}-2026-${code(4)}`;
  const referral=`${name.toLowerCase().replace(/[^a-z0-9]/g,"")}-${code(4)}`;
  return {username:name,points:0,recovery,referral,created:Date.now(),lastCheckin:null,lastTaskAt:0,day:today(),daily:{ads:0,quiz:0,read:0,big:0},hourSpin:null,claimedPassages:[],usedQuestions:[],history:{[today()]:0},referrer:ref,referralPaid:false,streak:0};
}

// --- FIREBASE SYNC ---
function cloudSave(){
  try{
    if(!user) return;
    if(typeof db !== "undefined" && db){
      db.collection("users").doc(user.username.toLowerCase()).set(JSON.parse(JSON.stringify(user)));
    }
  }catch(e){ console.log("cloud save skipped", e); }
}
async function cloudGet(username){
  try{
    if(typeof db === "undefined" || !db) return null;
    const doc = await db.collection("users").doc(username.toLowerCase()).get();
    return doc.exists ? doc.data() : null;
  }catch(e){ console.log("cloud get skipped", e); return null; }
}
function save(){ if(user){ store.set(user); cloudSave(); } }
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600)}
function addPoints(n,label="Task completed"){user.points=+(user.points+n).toFixed(1);user.history[today()]=(user.history[today()]||0)+n;user.lastTaskAt=Date.now();save();toast(`+${n} point${n===1?"":"s"} · ${label}`);render()}
function resetDay(){if(user.day!==today()){user.day=today();user.daily={ads:0,quiz:0,read:0,big:0};user.usedQuestions=[];save()}}
function canTask(){return Date.now()-user.lastTaskAt>=20000}
function remaining(){return Math.max(0,20000-(Date.now()-user.lastTaskAt))}
function cooldownHTML(){return `<div class="card"><div class="row"><b>Next task available in</b><span class="timer" id="cooldown">20s</span></div><div class="ad-slot"><div><strong>AD ZONE · COOLDOWN</strong>Approved ad placement placeholder</div></div></div>`}
function ad(id,label){return `<div class="ad-slot" id="monetag-zone-${id}"><div><strong>MONETAG ZONE ${id} · ${label}</strong>Paste the approved body-zone code here when supplied by Monetag.</div></div>`}
function shell(content,nav=true){
  $("#app").innerHTML=`<div class="app-shell">
   <header class="topbar"><div class="brand">T<span>A</span>SK</div><div class="top-user">${user?`<strong>@${user.username}</strong>${fmt(user.points)} points`:"Simple rewards demo"}</div></header>
   ${content}
   ${page!=="output"?ad(6,"BOTTOM BANNER"):""}
   ${nav&&user?`<nav class="bottom-nav">${[["home","⌂","Home"],["tasks","▦","Tasks"],["output","↗","Output"],["profile","◉","Profile"]].map(([p,i,l])=>`<button class="nav-item ${page===p?"active":""}" data-page="${p}"><span>${i}</span><span>${l}</span></button>`).join("")}</nav>`:""}
  </div>`;
  document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>go(b.dataset.page));
  document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>go(b.dataset.back));
  if(page==="output")drawOutput();
  if(page==="home"&&remaining()>0)startCooldownTicker();
}
function go(p){clearInterval(quizTimer);page=p;render()}
function head(title,back="home"){return `<div class="page-head"><button class="back" data-back="${back}">‹</button><h1>${title}</h1></div>`}
function landing(){shell(`<main class="content"><section class="hero"><div class="hero-mark">T</div><h1>Make every day<br><em>count.</em></h1><p>Build positive habits, learn something new and track your progress with TASK.</p></section><div class="card"><h2 class="section-title">Get started</h2><button class="primary" id="signupBtn">Create your account</button><button class="secondary" style="width:100%;margin-top:10px" id="recoverBtn">Recover old account</button><p class="muted" style="text-align:center;margin:13px 0 0">Username only · No password required in this demo</p></div><div class="notice">Demo notice: points are stored only in this browser. They have no cash value and cannot be independently verified.</div></main>`,false);
 $("#signupBtn").onclick=()=>authForm("signup");$("#recoverBtn").onclick=()=>authForm("recover")}
function authForm(mode){const signup=mode==="signup";shell(`<main class="content"><div class="page-head"><button class="back" id="authBack">‹</button><h1>${signup?"Create account":"Recover account"}</h1></div><div class="card"><label class="label">USERNAME</label><input id="username" class="field" placeholder="Choose a unique username" maxlength="20" autocomplete="off">${signup?"":`<label class="label">RECOVERY CODE</label><input id="recovery" class="field" placeholder="Enter your recovery code" autocomplete="off">`}<button class="primary" id="authSubmit">${signup?"Create account":"Recover account"}</button><p class="muted">Use 3–20 letters, numbers or underscores.</p></div><div class="notice">This frontend demo can recover an account from a recovery code. If you use the same username + recovery code on another device, it will load from the cloud.</div></main>`,false);
 $("#authBack").onclick=landing;$("#authSubmit").onclick=async ()=>{
  const name=$("#username").value.trim();
  if(!/^[a-zA-Z0-9_]{3,20}$/.test(name)){toast("Username must be 3–20 letters, numbers or underscores.");return}
  if(signup){
    const taken = await cloudGet(name);
    if(taken){ toast("That username already exists. Try another or Recover."); return; }
    if(store.get()){toast("You already have an account on this device.");return}
    user=makeUser(name,new URLSearchParams(location.search).get("ref"));save();toast("Account created. Save your recovery code.");go("profile")
  }
  else{
    const rec = $("#recovery").value.trim().toUpperCase();
    const existing = store.get();
    if(existing && existing.username.toLowerCase()===name.toLowerCase() && existing.recovery===rec){ user=existing; toast("Account recovered."); go("home"); return; }
    toast("Checking cloud...");
    const cloudUser = await cloudGet(name);
    if(cloudUser && cloudUser.recovery===rec){ user=cloudUser; save(); toast("Account recovered from cloud."); go("home"); }
    else toast("Account or recovery code not found.");
  }
 }}
function home(){resetDay();const pct=Math.min(100,(user.points%100));shell(`<main class="content"><div class="row" style="margin-bottom:14px"><div><div class="muted">Welcome back,</div><h2 style="font:700 21px Poppins;margin:3px 0">@${user.username}</h2></div><span class="pill">● Active</span></div><section class="balance"><small>YOUR TOTAL POINTS</small><div class="points">${fmt(user.points)} <span style="font-size:15px">pts</span></div><div class="balance-foot"><span>Keep building your streak</span><span>✦ TASK</span></div></section><div class="stats"><div class="stat"><span class="muted">🔥 Current streak</span><b>${user.streak||0} days</b></div><div class="stat"><span class="muted">🎯 Daily progress</span><b>${Math.round(pct)}%</b></div></div><div class="card"><div class="row"><b class="section-title" style="margin:0">Your progress</b><span class="muted">${Math.round(pct)}%</span></div><div class="progress"><span style="width:${pct}%"></span></div><small class="muted">Progress indicator for your demo points balance.</small></div>${ad(1,"DASHBOARD BANNER")}<div class="row" style="margin:20px 0 12px"><h3 class="section-title" style="margin:0">Quick actions</h3><button class="small-btn" id="allTasks">See all →</button></div><div class="task-list"><div class="task"><div class="task-icon">☀️</div><div class="task-info"><b>Daily check-in</b><small>Claim your daily point</small></div><button class="secondary" id="checkin">Claim</button></div><div class="task"><div class="task-icon">🎡</div><div class="task-info"><b>Spin & Win</b><small>Once every hour</small></div><button class="secondary" id="spinQuick">Spin</button></div></div>${remaining()>0?cooldownHTML():""}</main>`);
 $("#allTasks").onclick=()=>go("tasks");$("#checkin").onclick=checkin;$("#spinQuick").onclick=spin}
function checkin(){if(user.lastCheckin===today()){toast("Daily check-in already claimed.");return}if(!canTask()){toast("Please wait for your cooldown.");return}user.lastCheckin=today();user.streak=(user.streak||0)+1;save();addPoints(1,"Daily check-in")}
function tasks(){resetDay();shell(`<main class="content">${head("Tasks")}<p class="muted">Small activities. Clear limits. Steady progress.</p>${remaining()>0?cooldownHTML():""}<div class="task-list"><div class="task"><div class="task-icon">☀️</div><div class="task-info"><b>Daily Check-in</b><small>1 point · Once per day</small></div><button class="secondary" id="checkinTask">Open</button></div><div class="task"><div class="task-icon">📣</div><div class="task-info"><b>Daily Ad Task</b><small>1 point · ${user.daily.ads}/5 today</small></div><button class="secondary" id="adTask">Open</button></div><div class="task"><div class="task-icon">🎡</div><div class="task-info"><b>Spin & Win</b><small>1 spin per hour</small></div><button class="secondary" id="spinTask">Open</button></div><div class="task"><div class="task-icon">🧠</div><div class="task-info"><b>Quick Quiz</b><small>10 questions · Score 7+ · ${user.daily.quiz}/3 today</small></div><button class="secondary" id="quizTask">Start</button></div><div class="task"><div class="task-icon">📖</div><div class="task-info"><b>Read & Earn</b><small>Read then answer 3 questions · ${user.daily.read}/3 today</small></div><button class="secondary" id="readTask">Read</button></div><div class="task"><div class="task-icon">💎</div><div class="task-info"><b>Bigger Gains</b><small>Extra activity · ${user.daily.big}/2 today</small></div><button class="secondary" id="vipTask">Explore</button></div></div>${ad(2,"TASKS PAGE BANNER")}</main>`);
 $("#checkinTask").onclick=checkin;$("#adTask").onclick=()=>{if(user.daily.ads>=5)return toast("Daily limit reached.");if(!canTask())return toast("Cooldown active.");user.daily.ads++;save();addPoints(1,"Daily activity");};$("#spinTask").onclick=spin;$("#quizTask").onclick=startQuiz;$("#readTask").onclick=startRead;$("#vipTask").onclick=()=>go("vip")}
function spin(){if(!canTask())return toast("Cooldown active.");const hour=new Date().toISOString().slice(0,13);if(user.hourSpin===hour
