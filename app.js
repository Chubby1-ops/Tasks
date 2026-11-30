const $ = (s, root=document) => root.querySelector(s);
const store = {
  get(){ try{return JSON.parse(localStorage.getItem("task_demo_v1")||"null")}catch(e){return null} },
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
  }catch(e){ return null; }
}
function save(){ if(user){ store.set(user); cloudSave(); } }
function toast(msg){const t=$("#toast"); if(!t) return; t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600)}
function addPoints(n,label="Task completed"){user.points=+(user.points+n).toFixed(1);user.history[today()]=(user.history[today()]||0)+n;user.lastTaskAt=Date.now();save();toast(`+${n} point${n===1?"":"s"} · ${label}`);render()}
function resetDay(){if(user && user.day!==today()){user.day=today();user.daily={ads:0,quiz:0,read:0,big:0};user.usedQuestions=[];save()}}
function canTask(){return Date.now()-user.lastTaskAt>=20000}
function remaining(){return Math.max(0,20000-(Date.now()-user.lastTaskAt))}
function cooldownHTML(){return `<div class="card"><div class="row"><b>Next task available in</b><span class="timer" id="cooldown">20s</span></div><div class="ad-slot"><div><strong>AD ZONE · COOLDOWN</strong>Approved ad placement placeholder</div></div></div>`}
function ad(id,label){return `<div class="ad-slot" id="monetag-zone-${id}"><div><strong>MONETAG ZONE ${id} · ${label}</strong>Paste the approved body-zone code here when supplied by Monetag.</div></div>`}
function startCooldownTicker(){
  clearInterval(cooldownTimer);
  cooldownTimer=setInterval(()=>{
    const el=$("#cooldown");
    if(!el){clearInterval(cooldownTimer);return}
    const r=remaining();
    if(r<=0){clearInterval(cooldownTimer);render();return}
    el.textContent=Math.ceil(r/1000)+"s";
  },1000);
}
function shell(content,nav=true){
  const appEl=$("#app"); if(!appEl) return;
  appEl.innerHTML=`<div class="app-shell">
   <header class="topbar"><div class="brand">T<span>A</span>SK</div><div class="top-user">${user?`<strong>@${user.username}</strong> ${fmt(user.points)} points`:"Simple rewards demo"}</div></header>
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

function render(){
  if(!user){ page="landing"; landing(); return; }
  if(page==="landing") page="home";
  if(page==="home") home();
  else if(page==="tasks") tasks();
  else if(page==="output") output();
  else if(page==="profile") profile();
  else if(page==="vip") vip();
  else home();
}

function landing(){
  shell(`<main class="content"><section class="hero"><div class="hero-mark">T</div><h1>Make every day<br><em>count.</em></h1><p>Build positive habits, learn something new and track your progress with TASK.</p></section><div class="card"><h2 class="section-title">Get started</h2><button class="primary" id="signupBtn">Create your account</button><button class="secondary" style="width:100%;margin-top:10px" id="recoverBtn">Recover old account</button><p class="muted" style="text-align:center;margin:13px 0 0">Username only · No password required in this demo</p></div><div class="notice">Demo notice: points are stored only in this browser. They have no cash value and cannot be independently verified.</div></main>`,false);
  $("#signupBtn").onclick=()=>authForm("signup");
  $("#recoverBtn").onclick=()=>authForm("recover");
}
function authForm(mode){
  const signup=mode==="signup";
  shell(`<main class="content"><div class="page-head"><button class="back" id="authBack">‹</button><h1>${signup?"Create account":"Recover account"}</h1></div><div class="card"><label class="label">USERNAME</label><input id="username" class="field" placeholder="Choose a unique username" maxlength="20" autocomplete="off">${signup?"":`<label class="label">RECOVERY CODE</label><input id="recovery" class="field" placeholder="Enter your recovery code" autocomplete="off">`}<button class="primary" id="authSubmit">${signup?"Create account":"Recover account"}</button><p class="muted">Use 3–20 letters, numbers or underscores.</p></div><div class="notice">Use the same username + recovery code on another device to load from the cloud.</div></main>`,false);
  $("#authBack").onclick=landing;
  $("#authSubmit").onclick=async ()=>{
    const name=$("#username").value.trim();
    if(!/^[a-zA-Z0-9_]{3,20}$/.test(name)){toast("Username must be 3–20 letters, numbers or underscores.");return}
    if(signup){
      const taken = await cloudGet(name);
      if(taken){ toast("That username already exists. Try another or Recover."); return; }
      if(store.get()){toast("You already have an account on this device.");return}
      user=makeUser(name,new URLSearchParams(location.search).get("ref"));save();toast("Account created. Save your recovery code.");go("profile");
    } else {
      const rec = $("#recovery").value.trim().toUpperCase();
      const existing = store.get();
      if(existing && existing.username.toLowerCase()===name.toLowerCase() && existing.recovery===rec){ user=existing; toast("Account recovered."); go("home"); return; }
      toast("Checking cloud...");
      const cloudUser = await cloudGet(name);
      if(cloudUser && cloudUser.recovery===rec){ user=cloudUser; save(); toast("Account recovered from cloud."); go("home"); }
      else toast("Account or recovery code not found.");
    }
  };
}
function home(){
  resetDay();
  const pct=Math.min(100,(user.points%100));
  shell(`<main class="content"><div class="row" style="margin-bottom:14px"><div><div class="muted">Welcome back,</div><h2 style="font:700 21px Poppins;margin:3px 0">@${user.username}</h2></div><span class="pill">● Active</span></div><section class="balance"><small>YOUR TOTAL POINTS</small><div class="points">${fmt(user.points)} <span style="font-size:15px">pts</span></div><div class="balance-foot"><span>Keep building your streak</span><span>✦ TASK</span></div></section><div class="stats"><div class="stat"><span class="muted">🔥 Current streak</span><b>${user.streak||0} days</b></div><div class="stat"><span class="muted">🎯 Daily progress</span><b>${Math.round(pct)}%</b></div></div><div class="card"><div class="row"><b class="section-title" style="margin:0">Your progress</b><span class="muted">${Math.round(pct)}%</span></div><div class="progress"><span style="width:${pct}%"></span></div><small class="muted">Progress indicator for your demo points balance.</small></div>${ad(1,"DASHBOARD BANNER")}<div class="row" style="margin:20px 0 12px"><h3 class="section-title" style="margin:0">Quick actions</h3><button class="small-btn" id="allTasks">See all →</button></div><div class="task-list"><div class="task"><div class="task-icon">☀️</div><div class="task-info"><b>Daily check-in</b><small>Claim your daily point</small></div><button class="secondary" id="checkin">Claim</button></div><div class="task"><div class="task-icon">🎡</div><div class="task-info"><b>Spin & Win</b><small>Once every hour</small></div><button class="secondary" id="spinQuick">Spin</button></div></div>${remaining()>0?cooldownHTML():""}</main>`);
  $("#allTasks").onclick=()=>go("tasks");
  $("#checkin").onclick=checkin;
  $("#spinQuick").onclick=spin;
}
function checkin(){
  if(user.lastCheckin===today()){toast("Daily check-in already claimed.");return}
  if(!canTask()){toast("Please wait for your cooldown.");return}
  user.lastCheckin=today();user.streak=(user.streak||0)+1;save();addPoints(1,"Daily check-in");
}
function tasks(){
  resetDay();
  shell(`<main class="content">${head("Tasks")}<p class="muted">Small activities. Clear limits. Steady progress.</p>${remaining()>0?cooldownHTML():""}<div class="task-list"><div class="task"><div class="task-icon">☀️</div><div class="task-info"><b>Daily Check-in</b><small>1 point · Once per day</small></div><button class="secondary" id="checkinTask">Open</button></div><div class="task"><div class="task-icon">📣</div><div class="task-info"><b>Daily Ad Task</b><small>1 point · ${user.daily.ads}/5 today</small></div><button class="secondary" id="adTask">Open</button></div><div class="task"><div class="task-icon">🎡</div><div class="task-info"><b>Spin & Win</b><small>1 spin per hour</small></div><button class="secondary" id="spinTask">Open</button></div><div class="task"><div class="task-icon">🧠</div><div class="task-info"><b>Quick Quiz</b><small>10 questions · Score 7+ · ${user.daily.quiz}/3 today</small></div><button class="secondary" id="quizTask">Start</button></div><div class="task"><div class="task-icon">📖</div><div class="task-info"><b>Read & Earn</b><small>Read then answer 3 questions · ${user.daily.read}/3 today</small></div><button class="secondary" id="readTask">Read</button></div><div class="task"><div class="task-icon">💎</div><div class="task-info"><b>Bigger Gains</b><small>Extra activity · ${user.daily.big}/2 today</small></div><button class="secondary" id="vipTask">Explore</button></div></div>${ad(2,"TASKS PAGE BANNER")}</main>`);
  $("#checkinTask").onclick=checkin;
  $("#adTask").onclick=()=>{if(user.daily.ads>=5)return toast("Daily limit reached.");if(!canTask())return toast("Cooldown active.");user.daily.ads++;save();addPoints(1,"Daily activity");};
  $("#spinTask").onclick=spin;
  $("#quizTask").onclick=startQuiz;
  $("#readTask").onclick=startRead;
  $("#vipTask").onclick=()=>go("vip");
}
function spin(){
  if(!canTask())return toast("Cooldown active.");
  const hour=new Date().toISOString().slice(0,13);
  if(user.hourSpin===hour)return toast("You have used this hour's spin.");
  user.hourSpin=hour;
  const reward=rand([.5,1,1.5,2]);
  save();
  addPoints(reward,"Spin reward");
}
function startQuiz(){
  if(user.daily.quiz>=3)return toast("Daily quiz limit reached.");
  if(!canTask())return toast("Cooldown active.");
  const qs = window.TASK_QUESTIONS || [];
  const available=qs.map((q,i)=>({q,i})).filter(x=>!user.usedQuestions.includes(x.i));
  if(available.length<10)return toast("Not enough unused questions in the starter bank.");
  const chosen=available.sort(()=>Math.random()-.5).slice(0,10).map(x=>x.q);
  chosen.forEach(q=>{q._opts=q.o.map((v,i)=>({v,correct:i===q.a})).sort(()=>Math.random()-.5)});
  quizState={chosen,index:0,score:0,selected:null,seconds:15};
  showQuestion();
}
function showQuestion(){
  clearInterval(quizTimer);
  const q=quizState.chosen[quizState.index];
  shell(`<main class="content">${head("Quick Quiz","tasks")}<div class="card"><div class="row"><span class="pill">QUESTION ${quizState.index+1}/10</span><span class="timer" id="qTimer">15s</span></div><div class="progress"><span style="width:${(quizState.index+1)*10}%"></span></div><p class="question">${q.q}</p><div id="options">${q._opts.map((o,i)=>`<button class="option" data-opt="${i}">${String.fromCharCode(65+i)}. ${o.v}</button>`).join("")}</div><button class="primary" id="nextQ" disabled>Continue</button></div><p class="muted">A question is marked incorrect when its timer expires.</p></main>`,false);
  let selected=null,done=false;
  document.querySelectorAll("[data-opt]").forEach(b=>b.onclick=()=>{if(done)return;selected=+b.dataset.opt;document.querySelectorAll(".option").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");$("#nextQ").disabled=false});
  const finish=()=>{if(done)return;done=true;clearInterval(quizTimer);if(selected!==null&&q._opts[selected].correct)quizState.score++;user.usedQuestions.push(window.TASK_QUESTIONS.indexOf(q));quizState.index++;if(quizState.index===10)endQuiz();else showQuestion();};
  $("#nextQ").onclick=finish;
  quizTimer=setInterval(()=>{quizState.seconds--;const el=$("#qTimer"); if(el) el.textContent=quizState.seconds+"s";if(quizState.seconds<=0)finish()},1000);
}
function endQuiz(){
  user.daily.quiz++;save();
  const won=quizState.score>=7;
  const score=quizState.score;
  shell(`<main class="content">${head("Quiz result")}<div class="card" style="text-align:center;padding:28px"><div style="font-size:44px">${won?"🏆":"📚"}</div><h2 class="section-title">${won?"Well done!":"Keep practising"}</h2><div class="points" style="color:var(--deep)">${score}/10</div><p class="muted">${won?"You reached the passing score.":"You need 7 correct answers to earn points."}</p><button class="primary" id="quizDone">Continue</button></div></main>`,false);
  if(won){user.points+=2;user.history[today()]=(user.history[today()]||0)+2;user.lastTaskAt=Date.now();save()}
  $("#quizDone").onclick=()=>go("tasks");
}
function startRead(){
  if(user.daily.read>=3)return toast("Daily reading limit reached.");
  if(!canTask())return toast("Cooldown active.");
  const pool=(window.TASK_PASSAGES||[]).filter(p=>!user.claimedPassages.includes(p.id));
  if(!pool.length)return toast("You have completed the starter reading library.");
  readState={passage:rand(pool),seconds:60};
  showRead();
}
function showRead(){
  const p=readState.passage;
  shell(`<main class="content">${head("Read & Earn","tasks")}<article class="card"><span class="pill">60 SECOND READING</span><h2 class="section-title" style="margin-top:14px">${p.title}</h2><p class="muted" style="font-size:14px;color:#405348">${p.body}</p><div class="row"><span class="muted">Reading time remaining</span><b class="timer" id="readTimer">60s</b></div><button class="primary" id="readContinue" disabled>Continue to questions</button></article></main>`,false);
  let s=60;
  const t=setInterval(()=>{s--;const el=$("#readTimer");if(el)el.textContent=s+"s";if(s<=0){clearInterval(t);const btn=$("#readContinue"); if(btn) btn.disabled=false}},1000);
  $("#readContinue").onclick=()=>{clearInterval(t);readQuestions()};
}
function readQuestions(){
  let p=readState.passage,idx=0,score=0;
  function show(){
    const q=p.questions[idx];
    shell(`<main class="content">${head("Reading check","tasks")}<div class="card"><span class="pill">QUESTION ${idx+1}/3</span><p class="question">${q.q}</p>${q.o.map((o,i)=>`<button class="option" data-read="${i}">${String.fromCharCode(65+i)}. ${o}</button>`).join("")}<button class="primary" id="readNext" disabled>Continue</button></div></main>`,false);
    let choice=null;
    document.querySelectorAll("[data-read]").forEach(b=>b.onclick=()=>{choice=+b.dataset.read;document.querySelectorAll(".option").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");$("#readNext").disabled=false});
    $("#readNext").onclick=()=>{
      if(q.a===choice)score++;
      idx++;
      if(idx<3)show();
      else{
        user.daily.read++;user.claimedPassages.push(p.id);
        if(score===3){user.points++;user.history[today()]=(user.history[today()]||0)+1;user.lastTaskAt=Date.now()}
        save();
        shell(`<main class="content">${head("Reading result")}<div class="card"><h2 class="section-title">${score}/3 correct</h2><p class="muted">${score===3?"You earned 1 point.":"Read carefully and try another passage next time."}</p><button class="primary" id="readDone">Continue</button></div></main>`,false);
        $("#readDone").onclick=()=>go("tasks");
      }
    };
  }
  show();
}
function vip(){
  resetDay();
  shell(`<main class="content">${head("Bigger Gains")}<div class="balance"><small>EXTRA ACTIVITY</small><div class="points">VIP Zone</div><div class="balance-foot"><span>Up to 2 activities daily</span><span>✦</span></div></div>${ad(7,"VIP BANNER A")}${ad(8,"VIP BANNER B")}<div class="card"><h3 class="section-title">Daily bonus activity</h3><p class="muted">Complete a short learning reflection to collect a demo point. Limit: 2 per day.</p><button class="primary" id="vipClaim" ${user.daily.big>=2?"disabled":""}>Complete activity · +1 point</button></div><div class="notice">VIP activities are demo interactions. No purchase, deposit or payment is required.</div></main>`);
  $("#vipClaim").onclick=()=>{if(user.daily.big>=2)return toast("Daily limit reached.");if(!canTask())return toast("Cooldown active.");user.daily.big++;save();addPoints(1,"Bigger Gains activity")};
}
function profile(){
  shell(`<main class="content">${head("Profile")}<div class="card"><div class="row"><div><div class="muted">YOUR USERNAME</div><h2 style="font:700 21px Poppins;margin:4px 0">@${user.username}</h2></div><span class="pill">Verified locally</span></div><p class="muted">Username is fixed for this browser profile.</p></div><div class="card"><div class="muted">TOTAL POINTS</div><div class="points" style="color:var(--deep)">${fmt(user.points)}</div></div><div class="card"><h3 class="section-title">Your referral link</h3><div class="code-box" id="refLink">${location.origin+location.pathname}?ref=${encodeURIComponent("@"+user.referral)}</div><button class="secondary" id="copyRef" style="margin-top:12px">Copy referral link</button><p class="muted">Referral rewards are shown as a UI concept only.</p></div><div class="card"><h3 class="section-title">Recovery code</h3><div class="code-box">${user.recovery}</div><p class="muted">Keep this code private. Use it to restore on another device.</p><button class="secondary" id="copyRecovery">Copy recovery code</button></div><div class="card"><button class="secondary" id="logout" style="width:100%">Log out on this browser</button></div></main>`);
  $("#copyRef").onclick=()=>copy($("#refLink").textContent);
  $("#copyRecovery").onclick=()=>copy(user.recovery);
  $("#logout").onclick=()=>{user=null;localStorage.removeItem("task_demo_v1");landing()};
}
function copy(t){if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>toast("Copied."));else toast("Copy is not available in this browser.")}
function verification(){
  const d=today().replaceAll("-","");
  let h=0;
  const s=`${user.username}|${user.points}|${d}|TASK-DEMO-SALT`;
  for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;
  return `TASK-${h.toString(16).slice(0,4).toUpperCase()}-${(h>>>8).toString(16).slice(0,4).toUpperCase()}`;
}
function output(){
  shell(`<main class="content">${head("Your Output")}<div class="card" id="outputCard"><div class="row"><div class="brand">T<span>A</span>SK</div><span class="pill">POINTS SUMMARY</span></div><h2 style="font:700 20px Poppins;margin:20px 0 4px">@${user.username}</h2><div class="muted">Total demo points</div><div class="points" style="color:var(--deep)">${fmt(user.points)}</div><div class="row"><div><div class="muted">DAILY VERIFICATION</div><b>${verification()}</b></div><canvas id="qr" width="100" height="100"></canvas></div><div class="watermark">TASK — @${user.username}<br>Generated: ${new Date().toLocaleString()}</div><div class="notice">Frontend demo verification only.</div></div><div class="card"><h3 class="section-title">Daily points · Last 7 days</h3><canvas id="pointsChart" height="190"></canvas></div><button class="primary" id="downloadBtn">Download summary image</button></main>`);
  const btn=$("#downloadBtn");
  if(btn) btn.onclick=()=>{
    const card=$("#outputCard");
    if(window.html2canvas && card){
      html2canvas(card).then(c=>{const a=document.createElement("a");a.download="task-summary.png";a.href=c.toDataURL();a.click();toast("Image downloaded.");});
    } else toast("Image download not available.");
  };
}
function drawOutput(){
  try{
    const q=$("#qr");
    if(q && window.QRCode) QRCode.toCanvas(q, verification(), {width:100, margin:1});
    const c=$("#pointsChart");
    if(c && window.Chart){
      if(chart) chart.destroy();
      const labels=[], data=[];
      for(let i=6;i>=0;i--){
        const d=new Date(); d.setDate(d.getDate()-i);
        labels.push(d.toLocaleDateString("en-NG",{weekday:"short"}));
        data.push(user.history[d.toISOString().slice(0,10)]||0);
      }
      chart=new Chart(c,{type:"bar",data:{labels:labels,datasets:[{data:data,backgroundColor:"#00c853"}]},options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}});
    }
  }catch(e){ console.log("output draw skipped", e); }
}
render();
